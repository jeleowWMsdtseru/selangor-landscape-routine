/* Reads Google Maps Timeline exports and checks them against the work plan. No page code here, so it can be tested in Node. */
(function(root){
const TZ=8*36e5,DAY=864e5,WORK0=7*60,WORK1=19*60; // Malaysia time, minutes of day
const day=t=>new Date(t+TZ).toISOString().slice(0,10);
const at=(d,m)=>Date.parse(d+'T00:00:00Z')-TZ+m*6e4;
const mins=t=>Math.round(((t+TZ)%DAY)/6e4);
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(Math.round(m)%60).padStart(2,'0');
const toM=s=>{const[a,b]=s.split(':');return +a*60+ +b};
const dow=d=>new Date(d+'T00:00:00Z').getUTCDay();
const addDay=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const dist=(a,b,c,d)=>{const k=Math.PI/180,x=(d-b)*k*Math.cos((a+c)/2*k),y=(c-a)*k;return 6371000*Math.hypot(x,y)};
const ll=v=>{if(v==null)return null;if(typeof v==='object'){if('latLng' in v)return ll(v.latLng);if('latitudeE7' in v)return[v.latitudeE7/1e7,v.longitudeE7/1e7];if('latE7' in v)return[v.latE7/1e7,v.lngE7/1e7];return null}
 const m=String(v).match(/(-?\d+(?:\.\d+)?)°?\s*,\s*(-?\d+(?:\.\d+)?)/);if(!m)return null;const a=+m[1],b=+m[2];return Math.abs(a)>90||Math.abs(b)>180?null:[a,b]};
const isHome=s=>/(^|_)HOME$/i.test(s||'');
class FileError extends Error{}
function parseExport(text){
 let j;try{j=JSON.parse(text)}catch(e){throw new FileError('The file is not complete JSON. It may have been cut off during upload. Ask the vendor to export and send it again.')}
 const V=[],P=[];let format,bad=0;
 const T=x=>{const t=Date.parse(x);return Number.isFinite(t)?t:null};
 const visit=(s,e,c,home)=>{s=T(s);e=T(e);if(s==null||e==null||e<s||!c){bad++;return}V.push({s,e,la:c[0],lo:c[1],home})};
 const point=(t,c)=>{if(t==null||!c){bad++;return}P.push({t,la:c[0],lo:c[1]})};
 const seg=s=>{if(s.visit){const c=s.visit.topCandidate||{};visit(s.startTime,s.endTime,ll(c.placeLocation),isHome(c.semanticType))}
  else if(s.timelinePath){for(const p of s.timelinePath)point(p.time?T(p.time):T(s.startTime)==null?null:T(s.startTime)+ +(p.durationMinutesOffsetFromStartTime||0)*6e4,ll(p.point))}
  else if(s.activity){point(T(s.startTime),ll(s.activity.start));point(T(s.endTime),ll(s.activity.end))}};
 if(j&&j.type==='FeatureCollection')throw new FileError('This is a Saved places export. It lists pinned places but has no visit times. Ask the vendor for the Timeline export.');
 if(Array.isArray(j)&&j.length&&j.some(s=>s&&(s.visit||s.timelinePath||s.activity))){format='iPhone Timeline';j.forEach(s=>s&&seg(s))}
 else if(j&&Array.isArray(j.semanticSegments)){format='Android Timeline';j.semanticSegments.forEach(s=>s&&seg(s))}
 else if(j&&Array.isArray(j.timelineObjects)){format='Google Takeout';for(const o of j.timelineObjects){const v=o.placeVisit,a=o.activitySegment;
  if(v)visit(v.duration?.startTimestamp,v.duration?.endTimestamp,ll(v.location),isHome(v.location?.semanticType));
  if(a){const s=T(a.duration?.startTimestamp),e=T(a.duration?.endTimestamp),w=a.waypointPath?.waypoints||[];point(s,ll(a.startLocation));w.forEach((p,i)=>point(s+(e-s)*(i+1)/(w.length+1),ll(p)));point(e,ll(a.endLocation));(a.simplifiedRawPath?.points||[]).forEach(p=>point(T(p.timestamp),ll(p)))}}}
 else if(j&&Array.isArray(j.locations))throw new FileError('This is a raw location history file with no visits. Ask the vendor for the Timeline export.');
 else throw new FileError('This is not a Google Maps Timeline export. Ask the vendor to use Export Timeline data on the crew phone.');
 if(!V.length&&!P.length)throw new FileError('The export has no visits or route points in it.');
 V.sort((a,b)=>a.s-b.s);P.sort((a,b)=>a.t-b.t);
 return{format,V,P,bad};
}
/* Keep work hours only, drop anything near a place Google labels home. Runs before anything is stored. */
function reduce(x,reg){
 const homes=[];for(const v of x.V)if(v.home&&!homes.some(h=>dist(h[0],h[1],v.la,v.lo)<100))homes.push([v.la,v.lo]);
 const nearHome=(a,b)=>homes.some(h=>dist(h[0],h[1],a,b)<500),D={};let dropped=0;
 const get=d=>D[d]||(D[d]={v:[],p:[],last:0});
 const cover=(s,e)=>{for(let d=day(s);;d=addDay(d,1)){const o=get(d);o.last=Math.max(o.last,Math.min(1440,Math.round((e-at(d,0))/6e4)));if(d>=day(e))break}};
 for(const v of x.V){if(v.e-v.s>60*DAY){dropped++;continue}cover(v.s,v.e);const d=day(v.s),s=mins(v.s),e=Math.round((v.e-at(d,0))/6e4);
  if(v.home||e<=WORK0||s>=WORK1||nearHome(v.la,v.lo)){dropped++;continue}
  get(d).v.push([Math.max(s,WORK0),Math.min(e,WORK1),+v.la.toFixed(6),+v.lo.toFixed(6)])}
 for(const p of x.P){cover(p.t,p.t);const d=day(p.t),m=mins(p.t);if(m<WORK0||m>WORK1||nearHome(p.la,p.lo)){dropped++;continue}get(d).p.push([+(((p.t-at(d,0))/6e4).toFixed(1)),+p.la.toFixed(5),+p.lo.toFixed(5)])}
 for(const d in D){const q=D[d].p;D[d].p=q.filter((p,i)=>!i||p[0]!==q[i-1][0]||p[1]!==q[i-1][1]||p[2]!==q[i-1][2])}
 const blind=reg?reg.sites.filter(z=>homes.some(h=>dist(h[0],h[1],z.lat,z.lng)<500+R(z))).map(z=>z.id):[];
 const ds=Object.keys(D).sort();if(blind.length)for(const d of ds)D[d].b=blind;
 return{format:x.format,bad:x.bad,dropped,kept:ds.reduce((n,d)=>n+D[d].v.length+D[d].p.length,0),days:D,from:ds[0],to:ds[ds.length-1],lastAt:D[ds[ds.length-1]].last};
}
const R=s=>s.radius||250;
function siteAt(sites,la,lo){let best=null,bd=1e9;for(const s of sites){const d=dist(la,lo,s.lat,s.lng);if(d<=R(s)&&d<bd){best=s;bd=d}}return best}
/* Which crew does this file belong to? The one whose sites it visits most. */
function detect(red,reg){const n={};for(const c of reg.crews){const S=reg.sites.filter(s=>s.crew===c.id);n[c.id]=0;for(const d in red.days)for(const v of red.days[d].v)if(v[1]-v[0]>=5&&siteAt(S,v[2],v[3]))n[c.id]++}
 const r=Object.entries(n).sort((a,b)=>b[1]-a[1]);return r[0]&&r[0][1]>=2&&r[0][1]>2*((r[1]||[,0])[1])?r[0][0]:null}
const nameCrew=(name,reg)=>{const u=name.toUpperCase();return(reg.crews.slice().sort((a,b)=>b.id.length-a.id.length).find(c=>u.includes(c.id.toUpperCase()))||{}).id||null};
function speedFlags(red){const out=[];for(const d in red.days){const p=red.days[d].p;for(let i=1;i<p.length;i++){const km=dist(p[i-1][1],p[i-1][2],p[i][1],p[i][2])/1000,h=Math.max(p[i][0]-p[i-1][0],.5)/60;if(km>3&&km/h>150){out.push({d,type:'speed',at:hm(p[i][0]),n:Math.round(km/h),km:Math.round(km)});break}}}return out}
const key=(o,until)=>o.v.filter(v=>v[1]<=until).map(v=>[v[0],v[1],v[2].toFixed(3),v[3].toFixed(3)]);
function differs(a,b,until){const A=key(a,until),B=key(b,until);if(A.length!==B.length)return true;return A.some((x,i)=>Math.abs(x[0]-B[i][0])>10||Math.abs(x[1]-B[i][1])>10||x[2]!==B[i][2]||x[3]!==B[i][3])}
/* Days already complete are never overwritten. A day still in progress is extended. */
function merge(store,crew,red){const C=store[crew]||(store[crew]={}),flags=[];let added=0,ext=0,same=0;
 for(const d in red.days){const n=red.days[d],o=C[d];
  if(!o){C[d]=n;added++;continue}
  const until=Math.min(o.last,n.last)-5;
  if(differs(o,n,until)){flags.push({d,type:'changed'});continue}
  if(n.last>o.last){C[d]=n;ext++}else same++}
 return{added,ext,same,flags}}
function union(I){I=I.slice().sort((a,b)=>a[0]-b[0]);let t=0,e=-1;for(const[a,b]of I){if(b<=e)continue;t+=b-Math.max(a,e);e=b}return t}
const tasksOn=(s,wd)=>s.tasks.filter(t=>t.days.includes(wd));
const ALLOW={late:45,short:.8,min:5};
function crewDay(reg,store,c,d){const wd=dow(d),rt=c.routes.find(r=>r.days.includes(wd)),o=store[c.id]&&store[c.id][d];
 const S=reg.sites.filter(s=>s.crew===c.id),res={crew:c,route:rt,o,stops:[],other:[],km:0,planKm:0,has:!!o,on:false};
 if(o){for(let i=1;i<o.p.length;i++){const k=dist(o.p[i-1][1],o.p[i-1][2],o.p[i][1],o.p[i][2])/1000;if(!(k>3&&k/(Math.max(o.p[i][0]-o.p[i-1][0],.5)/60)>150))res.km+=k}
  res.on=o.v.length>0||o.p.length>3}
 if(!rt)return res;
 const path=c.paths[rt.path]||[];for(let i=1;i<path.length;i++)res.planKm+=dist(...path[i-1],...path[i])/1000;
 const by={};if(o)for(const v of o.v){const s=siteAt(S,v[2],v[3]);if(s)(by[s.id]||(by[s.id]=[])).push([v[0],v[1]]);else if(v[1]-v[0]>=15&&!(v[0]>=745&&v[1]<=850)&&!(c.depot&&dist(v[2],v[3],...c.depot)<300))res.other.push(v)}
 rt.stops.forEach((st,i)=>{const s=S.find(x=>x.id===st.site),t=tasksOn(s,wd),need=t.reduce((n,x)=>n+x.mins,0),plan=toM(st.arrive);
  let I=by[s.id]||[],src='visit';
  if(!I.length&&o){const q=o.p.filter(p=>dist(p[1],p[2],s.lat,s.lng)<=R(s)).map(p=>p[0]);let a=null,b=null;for(const m of q){if(a==null||m-b>20){if(a!=null&&b-a>=ALLOW.min)I.push([a,b]);a=m}b=m}if(a!=null&&b-a>=ALLOW.min)I.push([a,b]);if(I.length)src='route points'}
  const got=Math.round(union(I)),arr=I.length?Math.min(...I.map(x=>x[0])):null,dep=I.length?Math.max(...I.map(x=>x[1])):null;let k;
  const blind=!!(o&&o.b&&o.b.includes(s.id));
  if(!o||(blind&&got<ALLOW.short*need))k='nodata';else if(got>=ALLOW.min){k=got>=ALLOW.short*need?(arr>plan+ALLOW.late?'late':'done'):(o.last<=dep+10?'waiting':'short')}
  else if(!res.on)k=o.last<plan+need+60?'waiting':'nodata';else k=o.last<plan+need+60?'waiting':'missed';
  res.stops.push({s,i,plan,need,tasks:t,got,arr,dep,I,k,src,blind})});
 return res}
const all=(reg,store,d)=>reg.crews.map(c=>crewDay(reg,store,c,d));
const count=L=>{const n={done:0,late:0,short:0,missed:0,waiting:0,nodata:0,total:0};for(const r of L)for(const s of r.stops){n[s.k]++;n.total++}n.ok=n.done+n.late;n.known=n.ok+n.short+n.missed;return n};
/* Last confirmed time each site had a given task */
function taskAge(reg,store,name,d,from){return reg.sites.filter(s=>s.tasks.some(t=>t.name===name)).map(s=>{const c=reg.crews.find(x=>x.id===s.crew);let last=null,sched=null;for(let x=d;x>=from;x=addDay(x,-1)){const st=crewDay(reg,store,c,x).stops.find(q=>q.s.id===s.id);if(!st||!st.tasks.some(t=>t.name===name))continue;if(!sched)sched={d:x,k:st.k};if(st.k==='done'||st.k==='late'){last=x;break}}
 return{s,c,last,sched,age:last?Math.round((Date.parse(d)-Date.parse(last))/DAY):null}})}
function checkReg(r){if(!r||!Array.isArray(r.crews)||!Array.isArray(r.sites))throw new FileError('This work plan has no crews or sites list.');
 for(const s of r.sites){if(!r.crews.some(c=>c.id===s.crew))throw new FileError('Site '+s.name+' belongs to a crew that is not in the list.');if(!(Math.abs(s.lat)<=90&&Math.abs(s.lng)<=180))throw new FileError('Site '+s.name+' has no valid location.');if(!Array.isArray(s.tasks))throw new FileError('Site '+s.name+' has no tasks.')}
 for(const c of r.crews){if(!Array.isArray(c.routes))throw new FileError('Crew '+c.id+' has no routes.');c.paths=c.paths||{};for(const x of c.routes)for(const s of x.stops)if(!r.sites.some(q=>q.id===s.site&&q.crew===c.id))throw new FileError('Crew '+c.id+' has a stop that is not one of its sites.')}return r}
root.LM={parseExport,reduce,detect,nameCrew,speedFlags,merge,crewDay,all,count,taskAge,checkReg,siteAt,dist,day,hm,dow,addDay,toM,FileError,ALLOW,TZ};
})(typeof window!=='undefined'?window:globalThis);
