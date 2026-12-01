/* English / Malay toggle shared by every page.
   Page code stays in English. This file swaps the text shown on screen, using the
   pairs in i18n/<page>.js, which call SelangorLang.add({...}).
   - A pair is natural text: {"12 people":"12 orang"}. Numbers and Selangor place
     names are treated as slots, so one pair covers every value.
   - Text with no full match is tried sentence by sentence, then through rules.
   - Anything without a pair stays in English. Run SelangorLang.missing() in the
     console, in Malay, to list it.
   - Put translate="no" on content that must never change, such as quoted posts. */
(()=>{
const KEY='selangor-lang',ATTR=['aria-label','title','placeholder','alt'];
const PLACES='Sabak Bernam|Hulu Selangor|Kuala Selangor|Kuala Langat|Hulu Langat|Petaling Jaya|Subang Jaya|Ampang Jaya|Shah Alam|Petaling|Klang|Gombak|Sepang|Kajang|Selayang';
const SLOT=new RegExp('\\b(?:'+PLACES+')\\b|\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?','g');
const MON={Jan:'Jan',Feb:'Feb',Mar:'Mac',Apr:'Apr',May:'Mei',Jun:'Jun',Jul:'Jul',Aug:'Ogos',Sep:'Sep',Sept:'Sep',Oct:'Okt',Nov:'Nov',Dec:'Dis',January:'Januari',February:'Februari',March:'Mac',April:'April',June:'Jun',July:'Julai',August:'Ogos',September:'September',October:'Oktober',November:'November',December:'Disember'};
const DATE=new RegExp('^(?:\\d{1,2}(?:[–-]\\d{1,2})? )?('+Object.keys(MON).sort((a,b)=>b.length-a.length).join('|')+')(?: \\d{2,4})?(?:,? \\d{1,2}:\\d{2})?$');
const exact=new Map(),tpl=new Map(),rules=[],miss=new Set(),hooks=[];
const norm=s=>s.replace(/\s+/g,' ').trim();
const key=s=>{const v=[];return[s.replace(SLOT,m=>{v.push(m);return/\d/.test(m)?'#':'@'}),v]};
function add(pairs,rs){for(const en in pairs){const e=norm(en),ms=pairs[en];exact.set(e,ms);const[k,v]=key(e);if(v.length){const used=[];
  const t=ms.replace(SLOT,m=>{const i=v.findIndex((x,j)=>x===m&&!used[j]);if(i<0)return m;used[i]=1;return'\u0001'+i+'\u0002'});
  if(!tpl.has(k))tpl.set(k,t)}}if(rs)rules.push(...rs);sweep()}
function one(s){if(exact.has(s))return exact.get(s);const[k,v]=key(s);if(v.length&&tpl.has(k))return tpl.get(k).replace(/\u0001(\d+)\u0002/g,(_,i)=>v[i]);
 const d=s.match(DATE);if(d)return s.replace(d[1],MON[d[1]]);for(const[re,f]of rules){const m=s.match(re);if(m)return typeof f==='string'?s.replace(re,f):f(m,tr)}return null}
function tr(s){s=norm(s);if(!/[A-Za-z]{2}/.test(s)&&!exact.has(s))return s;let r=one(s);if(r!=null)return r;
 for(const re of[/(?<=[.!?])\s+/,/(?<=[:;])\s+/]){const p=s.split(re);if(p.length<2)continue;const q=p.map(x=>/[A-Za-z]{2}/.test(x)?one(x):x);if(q.some((x,i)=>x!=null&&x!==p[i])){q.forEach((x,i)=>x==null&&miss.add(p[i]));return q.map((x,i)=>x==null?p[i]:x).join(' ')}}
 miss.add(s);return s}
const full=raw=>{const c=raw.trim();if(!c)return raw;const t=tr(c);return t===c?raw:raw.slice(0,raw.indexOf(c))+t+raw.slice(raw.indexOf(c)+c.length)};
const q=new URLSearchParams(location.search).get('lang');let saved;try{saved=localStorage.getItem(KEY)}catch(e){}
let lang=q==='ms'||q==='en'?q:saved==='ms'?'ms':'en',ready=false;const keep=()=>{try{localStorage.setItem(KEY,lang)}catch(e){}};if(q)keep();
const st=new WeakMap(),as=new WeakMap();
const skip=el=>!el||el.closest('script,style,noscript,[translate="no"],.sl-lang');
function text(n){if(skip(n.parentElement))return;let o=st.get(n);if(!o||n.data!==o.out)st.set(n,o={src:n.data,out:n.data});
 const p=n.parentElement;if(p.tagName==='OPTION'&&!p.hasAttribute('value'))p.setAttribute('value',norm(o.src));
 const w=lang==='ms'?full(o.src):o.src;o.out=w;if(n.data!==w)n.data=w}
function attrs(el){if(skip(el))return;let o=as.get(el);for(const a of ATTR){if(!el.hasAttribute(a))continue;if(!o)as.set(el,o={});const v=el.getAttribute(a);let r=o[a];if(!r||v!==r.out)r=o[a]={src:v,out:v};const w=lang==='ms'?full(r.src):r.src;r.out=w;if(v!==w)el.setAttribute(a,w)}}
function walk(root){if(root.nodeType===3)return text(root);if(root.nodeType!==1||/^(SCRIPT|STYLE)$/.test(root.tagName))return;attrs(root);const w=document.createTreeWalker(root,5);let n;while(n=w.nextNode())n.nodeType===3?text(n):attrs(n)}
let on=false;const mo=new MutationObserver(ms=>{if(lang==='en'&&!on)return;for(const m of ms){if(m.type==='childList')m.addedNodes.forEach(walk);else if(m.type==='characterData')text(m.target);else attrs(m.target)}});
let title;function sweep(){if(!ready)return;if(lang==='ms')on=true;if(on)walk(document.body);title=title||document.title;document.title=lang==='ms'?tr(title):title;document.documentElement.lang=lang;
 document.querySelectorAll('.sl-lang button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.l===lang));hooks.forEach(f=>f(lang,tr))}
function set(l){lang=l;keep();sweep();if(history.replaceState&&/[?&]lang=/.test(location.search)){const u=new URL(location);u.searchParams.set('lang',l);history.replaceState(null,'',u)}}
function ui(){const d=document.createElement('div');d.className='sl-lang';d.setAttribute('role','group');d.setAttribute('aria-label','Language / Bahasa');
 d.innerHTML='<button type="button" data-l="en" lang="en" title="English">EN</button><button type="button" data-l="ms" lang="ms" title="Bahasa Melayu">BM</button>';
 d.onclick=e=>{const b=e.target.closest('button');if(b)set(b.dataset.l)};
 const c=document.createElement('style');c.textContent='.sl-lang{display:inline-flex;flex:none;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.32);border-radius:10px;padding:3px;gap:2px}.sl-lang button{all:unset;box-sizing:border-box;cursor:pointer;font:700 13px/1 "Plus Jakarta Sans",system-ui,sans-serif;color:#fff;min-width:40px;min-height:34px;display:grid;place-items:center;border-radius:7px}.sl-lang button[aria-pressed=true]{background:#fff;color:#1e1b4b}.sl-lang button:focus-visible{outline:2px solid #f97316;outline-offset:2px}.sl-top{position:absolute;right:20px;top:28px}@media print{.sl-lang{display:none!important}}';
 document.head.append(c);const h=document.querySelector('body>header'),a=document.querySelector('body>aside'),w=h&&h.querySelector(':scope>.wrap'),nav=h&&h.querySelector('nav');
 if(w){w.style.position='relative';d.classList.add('sl-top');d.style.top='0';w.append(d)}
 else if(nav){nav.parentElement.insertBefore(d,nav);if(getComputedStyle(nav.parentElement).position==='static')nav.parentElement.style.position='relative';const s=document.createElement('style');s.textContent='header .sl-lang{order:5}@media(max-width:700px){header .sl-lang{position:absolute;right:16px;top:8px}}';document.head.append(s)}
 else if(a){d.style.cssText='float:right;margin:0 0 8px 12px';a.prepend(d)}else{d.style.cssText='position:fixed;right:16px;top:16px;z-index:9999;background:#1e1b4b';document.body.append(d)}}
window.SelangorLang={add,set,tr,onchange:f=>{hooks.push(f);ready&&f(lang,tr)},missing:()=>[...miss],get lang(){return lang}};
const start=()=>{ui();ready=true;sweep();mo.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR})};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();
})();
