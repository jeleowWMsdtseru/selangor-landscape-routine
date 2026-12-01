/**
 * Shared vendor uploads for this app.
 *
 * Crew location data, so: the store is private, every call needs a code, and a
 * vendor code can write its own crews only and never reads movements back.
 * The browser removes home areas and off-hours movement before sending; the
 * checks here re-apply the hours limit and rebuild every record field by field.
 *
 * LANDSCAPE_SECRET is the viewer's own code and the key vendor codes derive from.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import '../parse.js';

const LM = globalThis.LM;
const KEEP_DAYS = 45, MAX_POINTS = 4000, MAX_VISITS = 200, ROOT = 'landscape/';
class Bad extends Error { constructor(status, code, extra) { super(code); this.status = status; this.extra = extra; } }

export async function blobStore() {
  const { get, put, del, list } = await import('@vercel/blob');
  return {
    async read(k) {
      const r = await get(ROOT + k, { access: 'private', useCache: false });
      if (!r || r.statusCode !== 200) return null;
      return { data: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag };
    },
    async write(k, v, etag) {
      await put(ROOT + k, JSON.stringify(v), { access: 'private', contentType: 'application/json', addRandomSuffix: false,
        allowOverwrite: Boolean(etag) , ...(etag ? { ifMatch: etag } : {}) });
    },
    async clear() { const r = await list({ prefix: ROOT + 'state/' }); if (r.blobs.length) await del(r.blobs.map((b) => b.url)); return r.blobs.length; },
  };
}
const conflict = (e) => /precondition|already exists|412/i.test(`${e?.name} ${e?.message}`);

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789X';
export function vendorCode(secret, vendor, version = 1) {
  const h = createHmac('sha256', secret).update(`landscape-vendor|${vendor}|${version}`).digest();
  return Array.from(h.subarray(0, 16), (n) => ABC[n % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
}

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export function cleanDays(days, today) {
  if (!days || typeof days !== 'object' || Array.isArray(days)) throw new Bad(400, 'bad_file');
  const out = {}, oldest = LM.addDay(today, -KEEP_DAYS + 1);
  for (const d of Object.keys(days)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(d)) throw new Bad(400, 'bad_file');
    if (d > today) throw new Bad(400, 'future');
    if (d < oldest) continue;
    const o = days[d];
    if (!o || !Array.isArray(o.v) || !Array.isArray(o.p) || !num(o.last, 0, 1440) || o.p.length > MAX_POINTS || o.v.length > MAX_VISITS) throw new Bad(400, 'bad_file');
    const v = o.v.filter((x) => Array.isArray(x) && num(x[0], 420, 1140) && num(x[1], x[0], 1140) && num(x[2], -90, 90) && num(x[3], -180, 180)).map((x) => [x[0], x[1], x[2], x[3]]);
    const p = o.p.filter((x) => Array.isArray(x) && num(x[0], 420, 1141) && num(x[1], -90, 90) && num(x[2], -180, 180)).map((x) => [x[0], x[1], x[2]]);
    out[d] = { v, p, last: Math.round(o.last) };
    if (Array.isArray(o.b)) out[d].b = o.b.filter((s) => typeof s === 'string' && s.length < 60).slice(0, 200);
  }
  if (!Object.keys(out).length) throw new Bad(400, 'too_old');
  return out;
}

let mockPlan;
async function loadMock() { return (mockPlan ||= JSON.parse(await readFile(new URL('../data/plan.json', import.meta.url), 'utf8'))); }

export function makeHandler({ store, secret, now = () => Date.now() }) {
  const plan = async () => { const r = await store.read('plan.json'); return r ? { reg: LM.checkReg(r.data), own: true, etag: r.etag } : { reg: LM.checkReg(await loadMock()), own: false }; };
  const meta = async () => (await store.read('meta.json')) || { data: { versions: {} }, etag: null };
  const codes = (reg, m) => [...new Set(reg.crews.map((c) => c.vendor))].sort().map((v) => ({ vendor: v, code: vendorCode(secret, v, m.versions[v] || 1) }));
  const retry = async (f) => { for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (!conflict(e) || i >= 4) throw e; await new Promise((r) => setTimeout(r, 60 + Math.random() * 200)); } } };

  return async function run(body) {
    const code = String(body.code || '').trim();
    if (code.length < 12 || code.length > 200) throw new Bad(401, 'code');
    const [P, M] = await Promise.all([plan(), meta()]);
    const { reg } = P, admin = same(code, secret);
    const vendor = admin ? null : (codes(reg, M.data).find((c) => same(code.toUpperCase(), c.code)) || {}).vendor;
    if (!admin && !vendor) throw new Bad(401, 'code');
    const mine = admin ? reg.crews : reg.crews.filter((c) => c.vendor === vendor);
    const needAdmin = () => { if (!admin) throw new Bad(403, 'not_allowed'); };
    const state = async (id) => (await store.read(`state/${id}.json`)) || { data: { days: {}, log: [] }, etag: null };

    switch (body.action) {
      case 'login': {
        const ids = new Set(mine.map((c) => c.id));
        const scoped = admin ? reg : { crews: mine.map((c) => ({ ...c, paths: {} })), sites: reg.sites.filter((s) => ids.has(s.crew)) };
        const last = admin ? null : await Promise.all(mine.map(async (c) => { const l = (await state(c.id)).data.log; return { crew: c.id, last: l[l.length - 1] ? { received: l[l.length - 1].received, to: l[l.length - 1].to } : null }; }));
        return { role: admin ? 'viewer' : 'vendor', vendor, plan: scoped, ownPlan: P.own, last, ...(admin ? { codes: codes(reg, M.data) } : {}) };
      }
      case 'crew': { needAdmin(); if (!reg.crews.some((c) => c.id === body.crew)) throw new Bad(404, 'crew'); return (await state(body.crew)).data; }
      case 'upload': {
        const c = mine.find((x) => x.id === body.crew);
        if (!c) throw new Bad(403, 'not_your_crew');
        const today = LM.day(now()), days = cleanDays(body.days, today), found = LM.detect({ days }, reg);
        if (found && found !== c.id) throw new Bad(409, 'wrong_crew', mine.some((x) => x.id === found) ? { found } : {});
        const ds = Object.keys(days).sort();
        return retry(async () => {
          const s = await state(c.id), st = { [c.id]: s.data.days };
          const m = LM.merge(st, c.id, { days: structuredClone(days) });
          const flags = m.flags.concat(LM.speedFlags({ days }).filter((x) => x.d >= LM.addDay(ds[ds.length - 1], -1)));
          if (!found) flags.push({ d: ds[ds.length - 1], type: 'nomatch' });
          const oldest = LM.addDay(today, -KEEP_DAYS + 1);
          for (const d of Object.keys(s.data.days)) if (d < oldest) delete s.data.days[d];
          const n = (v) => Math.max(0, Math.min(1e7, Math.round(+v || 0)));
          const e = { name: String(body.name || 'file').slice(0, 120), received: new Date(now() + LM.TZ).toISOString().slice(0, 16).replace('T', ' '), crew: c.id, by: admin ? 'viewer' : vendor,
            format: ['iPhone Timeline', 'Android Timeline', 'Google Takeout'].includes(body.format) ? body.format : 'Unknown', kept: ds.reduce((t, d) => t + days[d].v.length + days[d].p.length, 0), dropped: n(body.dropped),
            from: ds[0], to: ds[ds.length - 1], lastAt: days[ds[ds.length - 1]].last, sha256: /^[0-9a-f]{64}$/.test(body.sha256) ? body.sha256 : null, m: { added: m.added, ext: m.ext, same: m.same }, flags };
          s.data.log = s.data.log.concat(e).slice(-200);
          await store.write(`state/${c.id}.json`, s.data, s.etag);
          return { entry: e };
        });
      }
      case 'plan': {
        needAdmin(); let r; try { r = LM.checkReg(body.plan); } catch (e) { throw new Bad(400, 'bad_plan', { message: e.message }); }
        if (!r.crews.every((c) => /^[A-Za-z0-9_-]{1,30}$/.test(c.id))) throw new Bad(400, 'bad_plan', { message: 'Crew codes may use letters, numbers and dashes only.' });
        await store.write('plan.json', r, P.etag); return { ok: true };
      }
      case 'newcode': {
        needAdmin(); if (!reg.crews.some((c) => c.vendor === body.vendor)) throw new Bad(404, 'vendor');
        const m = { versions: { ...M.data.versions, [body.vendor]: (M.data.versions[body.vendor] || 1) + 1 } };
        await store.write('meta.json', m, M.etag); return { codes: codes(reg, m) };
      }
      case 'clear': needAdmin(); if (body.confirm !== 'DELETE') throw new Bad(400, 'confirm'); return { removed: await store.clear() };
      default: throw new Bad(400, 'action');
    }
  };
}

/* Only this site's own pages may call the function. A missing Origin is allowed: some browsers leave it out. */
export function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  let host; try { host = new URL(origin).host; } catch { return false; }
  return host === String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!originAllowed(req)) return res.status(403).json({ error: 'origin' });
  const secret = (process.env.LANDSCAPE_SECRET || '').trim();
  if (secret.length < 32 || !(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)) return res.status(503).json({ error: 'not_set_up' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || typeof body !== 'object') throw new Bad(400, 'body');
    return res.status(200).json(await makeHandler({ store: await blobStore(), secret })(body));
  } catch (e) {
    if (e instanceof Bad) return res.status(e.status).json({ error: e.message, ...(e.extra || {}) });
    console.error('landscape', e?.name, e?.message);
    return res.status(500).json({ error: 'server' });
  }
}
