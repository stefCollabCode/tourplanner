/* Radpack-Test: optionen – Unterkunft-Optionen werden einzeln zusammengeführt (8.15). Aufruf: node tests/optionen.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const os=require('os');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const U={a:{id:'u1',email:'anna@x.de'},b:{id:'u2',email:'ben@x.de'}};
let trips={},members=[{trip_id:'t1',email:'ben@x.de',created_at:'2026-01-01T00:00:00Z',invited_by:'u1'}],profiles={};let updates=0;
const day=(acc)=>({type:'ride',from:'A',to:'B',km:10,acc});
trips.t1={id:'t1',owner:'u1',version:1,data:{id:'t1',name:'Alpen',start:'2027-06-01',days:[Object.assign(day({name:'Hotel',status:'gebucht'}),{id:'d0',cands:[{name:'Alt 1',status:'Idee'},{name:'Alt 2',status:'Idee'}]}),day({name:'Camp',status:'angefragt'}),day({})],todos:[]}};
const isMem=(u,id)=>trips[id]&&(trips[id].owner===u.id||members.some(m=>m.trip_id===id&&m.email===u.email));
const f=(q,r)=>q.filters.every(([k,v])=>r[k]===v);
const db=s=>{const q=JSON.parse(s),u=q.user,out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'){if(q.op==='select')return out(Object.values(trips).filter(t=>isMem(u,t.id)).map(t=>JSON.parse(JSON.stringify(t))));
  if(q.op==='insert'){const p=q.payload;trips[p.id]={id:p.id,data:JSON.parse(JSON.stringify(p.data)),version:1,owner:u.id};const r={version:1,owner:u.id};return out(q.single?r:[r])}
  if(q.op==='update'){const r=Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t));r.forEach(t=>{t.data=JSON.parse(JSON.stringify(q.payload.data));t.version++;updates++});return out(r.map(t=>({version:t.version})))}}
 if(q.table==='trip_members'&&q.op==='select')return out(members.filter(m=>isMem(u,m.trip_id)&&f(q,m)));
 if(q.table==='profiles'&&q.op==='select')return out([]);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8792,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};const errs=[];
 const dev=async who=>{const ctx=await b.newContext();const pg=await ctx.newPage();pg.on('dialog',d=>d.accept());pg.on('pageerror',e=>errs.push(e.message));
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>'{}');await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(u=>{if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.clear();localStorage.setItem('fake-sb-session',JSON.stringify({user:u}))}},U[who]);return pg};
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));const until=async(f,n=150)=>{for(let i=0;i<n&&!f();i++)await sleep(100);return f()};
 /* Abgleich anstoßen und warten, bis die Warteschlange leer ist */
 const sync=pg=>pg.evaluate(async()=>{cloudNow();await sleep(50);await CQ;await CQ});
 const off=pg=>pg.evaluate(()=>{clearTimeout(PUSHT);window.__cs=cloudSoon;cloudSoon=()=>{}});
 const on=async pg=>{await pg.evaluate(()=>{cloudSoon=window.__cs});await sync(pg)};
 const T=(pg,f,a)=>pg.evaluate(f,a);const cands=()=>trips.t1.data.days[0].cands||[];const names=()=>cands().map(c=>c.name).join(',');
 const day0=pg=>T(pg,()=>S.trips.find(x=>x.id==='t1').days[0]);
 const A=await dev('a'),B=await dev('b');await Promise.all([A.goto('http://localhost:8792/'),B.goto('http://localhost:8792/')]);
 await Promise.all([A,B].map(pg=>pg.waitForFunction(()=>USER&&S.trips.some(t=>t.id==='t1'))));await sync(A);await sync(B);

 // 1. Ältere Optionen ohne Kennung: beide Geräte vergeben dieselbe
 const ia=(await day0(A)).cands.map(c=>c.id),ib=(await day0(B)).cands.map(c=>c.id);
 chk('Alte Optionen: Kennung vorhanden und auf beiden Geräten gleich',ia.length===2&&ia.every(Boolean)&&ia.join()===ib.join()&&ia[0]!==ia[1],[ia,ib]);
 chk('Neue Option bekommt eine Kennung',await T(A,()=>typeof newCand().id==='string'&&newCand().id!==newCand().id));
 chk('Doppelte Kennungen werden ersetzt',await T(A,()=>{const d=fixDay({id:'x1',type:'ride',cands:[{id:'k1',name:'a'},{id:'k1',name:'b'},{name:'c'}]});const s=d.cands.map(c=>c.id);return s.length===3&&new Set(s).size===3&&s[0]==='k1'}));

 // 2. Gleichzeitig je eine Option hinzufügen: beide bleiben
 await off(B);await T(B,()=>{const t=S.trips.find(x=>x.id==='t1');t.days[0].cands.push(Object.assign(newCand(),{name:'Von Ben'}));saveLocal()});
 await T(A,()=>{const t=S.trips.find(x=>x.id==='t1');t.days[0].cands.push(Object.assign(newCand(),{name:'Von Anna'}));saveLocal()});await sync(A);
 await until(()=>/Von Anna/.test(names()));await on(B);await until(()=>/Von Ben/.test(names()));
 chk('Gleichzeitig hinzugefügt: beide Optionen in der Cloud',/Alt 1/.test(names())&&/Alt 2/.test(names())&&/Von Anna/.test(names())&&/Von Ben/.test(names())&&cands().length===4,names());
 chk('Kein Konflikt-Hinweis',!/gleichzeitig/.test(await B.textContent('#toast')),await B.textContent('#toast'));
 await sync(A);chk('A sieht beide neuen Optionen',(await day0(A)).cands.length===4,(await day0(A)).cands.map(c=>c.name));

 // 3. Gleichzeitig verschiedene Optionen ändern: beide Änderungen bleiben
 await off(B);await T(B,()=>{const c=S.trips.find(x=>x.id==='t1').days[0].cands.find(c=>c.name==='Alt 2');c.status='angefragt';saveLocal()});
 await T(A,()=>{const c=S.trips.find(x=>x.id==='t1').days[0].cands.find(c=>c.name==='Alt 1');c.pp=50;saveLocal()});await sync(A);
 await until(()=>cands().some(c=>c.pp===50));await on(B);await until(()=>cands().some(c=>c.status==='angefragt'));
 const c1=cands().find(c=>c.name==='Alt 1'),c2=cands().find(c=>c.name==='Alt 2');
 chk('Verschiedene Optionen geändert: beide Änderungen da',c1&&c1.pp===50&&c2&&c2.status==='angefragt',cands());

 // 4. A löscht eine Option, B ändert eine andere
 await sync(A);await off(B);await T(B,()=>{const c=S.trips.find(x=>x.id==='t1').days[0].cands.find(c=>c.name==='Von Ben');c.by='Ben';saveLocal()});
 await T(A,()=>{const d=S.trips.find(x=>x.id==='t1').days[0];d.cands=d.cands.filter(c=>c.name!=='Von Anna');saveLocal()});await sync(A);
 await until(()=>!/Von Anna/.test(names()));await on(B);await until(()=>cands().some(c=>c.by==='Ben'));
 chk('Gelöschte Option bleibt gelöscht, Änderung an anderer bleibt',!/Von Anna/.test(names())&&cands().find(c=>c.name==='Von Ben')?.by==='Ben'&&cands().length===3,cands());

 // 5. Bearbeiten im Tag-Fenster behält die Kennung
 await sync(A);const before=(await day0(A)).cands.map(c=>c.id);
 await T(A,()=>{S.active='t1';render();dayOpen(0)});await A.waitForSelector('#mDay:not([hidden]) #cList [data-c="0"]');
 await A.fill('#cList [data-c="0"] [data-k=name]','Alt 1 neu');await T(A,()=>daySave());
 const after=(await day0(A)).cands;
 chk('Tag-Fenster: Kennungen der Optionen bleiben',after.map(c=>c.id).join()===before.join()&&after[0].name==='Alt 1 neu',[before,after.map(c=>c.id)]);
 await T(A,()=>{dayOpen(0)});await A.waitForSelector('#mDay:not([hidden]) [data-act=c-add]');await A.click('#mDay [data-act=c-add]');
 await A.fill('#cList [data-c="3"] [data-k=name]','Neu im Fenster');await T(A,()=>daySave());
 const ids=(await day0(A)).cands.map(c=>c.id);chk('Tag-Fenster: neue Option mit eigener Kennung',ids.length===4&&new Set(ids).size===4&&ids.every(Boolean),ids);

 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
