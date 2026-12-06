/* Radpack-Test: zusammenfuehren – Aufruf: node tests/zusammenfuehren.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const os=require('os');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const U={a:{id:'u1',email:'anna@x.de'},b:{id:'u2',email:'ben@x.de'}};
let trips={},members=[{trip_id:'t1',email:'ben@x.de',created_at:'2026-01-01T00:00:00Z',invited_by:'u1'}],profiles={};let updates=0;
const day=(acc)=>({type:'ride',from:'A',to:'B',km:10,acc});
trips.t1={id:'t1',owner:'u1',version:1,data:{id:'t1',name:'Alpen',start:'2027-06-01',days:[day({name:'Hotel',status:'gebucht'}),day({name:'Camp',status:'angefragt'}),day({})],todos:[]}};
const isMem=(u,id)=>trips[id]&&(trips[id].owner===u.id||members.some(m=>m.trip_id===id&&m.email===u.email));
const f=(q,r)=>q.filters.every(([k,v])=>r[k]===v);
const db=s=>{const q=JSON.parse(s),u=q.user,out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'){if(q.op==='select')return out(Object.values(trips).filter(t=>isMem(u,t.id)).map(t=>JSON.parse(JSON.stringify(t))));
  if(q.op==='insert'){const p=q.payload;trips[p.id]={id:p.id,data:JSON.parse(JSON.stringify(p.data)),version:1,owner:u.id};const r={version:1,owner:u.id};return out(q.single?r:[r])}
  if(q.op==='update'){const r=Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t));r.forEach(t=>{t.data=JSON.parse(JSON.stringify(q.payload.data));t.version++;updates++});return out(r.map(t=>({version:t.version})))}}
 if(q.table==='trip_members'&&q.op==='select')return out(members.filter(m=>isMem(u,m.trip_id)&&f(q,m)));
 if(q.table==='profiles'&&q.op==='select')return out([]);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8773,async()=>{
 const b=await chromium.launch();const dev=async who=>{const ctx=await b.newContext();const pg=await ctx.newPage();pg.on('dialog',d=>d.accept());pg.on('pageerror',e=>console.log('ERR',e.message));
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>'{}');await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(u=>{if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.clear();localStorage.setItem('fake-sb-session',JSON.stringify({user:u}))}},U[who]);return pg};
 const A=await dev('a'),B=await dev('b');
 await Promise.all([A.goto('http://localhost:8773/'),B.goto('http://localhost:8773/')]);await A.waitForTimeout(3000);
 for(let i=0;i<3;i++){await Promise.all([A.evaluate(()=>cloudNow()),B.evaluate(()=>cloudNow())]);await A.waitForTimeout(2500)}
 const names=async pg=>pg.evaluate(()=>S.trips.map(t=>t.name));
 console.log('Szenario 1 (beide öffnen, keine Änderung): A',await names(A),'B',await names(B),'Updates',updates);
 // Szenario 2: B ändert, Push geht verloren (App zu), A ändert anderes, B kommt zurück
 await B.evaluate(()=>{clearTimeout(PUSHT);window.__cs=cloudSoon;cloudSoon=()=>{};const t=S.trips.find(x=>x.id==='t1');(t.days[0].tix=t.days[0].tix||{})['kettenöl']={m:'zug',s:'offen'};saveLocal()});
 await A.evaluate(()=>{const t=S.trips.find(x=>x.id==='t1');t.notes='Treffpunkt Bahnhof';save()});await A.waitForTimeout(2500);
 await B.evaluate(()=>{cloudSoon=window.__cs;cloudNow()});await B.waitForTimeout(2500);
 console.log('Szenario 2 (verschiedene Änderungen): B',await names(B),'Cloud t1 todos',Object.keys(trips.t1.data.days[0].tix||{}),'notes',trips.t1.data.notes);
 // Szenario 3: gleiche Änderung auf beiden
 await A.evaluate(()=>{const t=S.trips.find(x=>x.id==='t1');t.persons=4;saveLocal()});
 await B.evaluate(()=>{const t=S.trips.find(x=>x.id==='t1');t.persons=4;saveLocal()});
 await A.evaluate(()=>cloudNow());await A.waitForTimeout(1500);await B.evaluate(()=>cloudNow());await B.waitForTimeout(2000);
 console.log('Szenario 3 (gleiche Änderung): B',await names(B));

 let pass=0,fail=0;const ok=(c,m,x)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m+(c?'':' '+JSON.stringify(x)))};
 const off=pg=>pg.evaluate(()=>{clearTimeout(PUSHT);window.__cs=cloudSoon;cloudSoon=()=>{}});
 const on=async pg=>{await pg.evaluate(()=>{cloudSoon=window.__cs;cloudNow()});await pg.waitForTimeout(2500)};
 const T=(pg,f)=>pg.evaluate(f);
 await A.evaluate(()=>cloudNow());await A.waitForTimeout(2000);
 // 4: gleiches Feld
 await off(B);await T(B,()=>{const t=S.trips.find(x=>x.id==='t1');t.notes='Von Ben';saveLocal()});
 await T(A,()=>{const t=S.trips.find(x=>x.id==='t1');t.notes='Von Anna';save()});await A.waitForTimeout(2500);
 await on(B);const tb=await B.textContent('#toast');
 ok(trips.t1.data.notes==='Von Ben','gleiches Feld: eigene Eingabe gilt',trips.t1.data.notes);ok(/zusammengeführt/.test(tb),'gleiches Feld: Hinweis',tb);
 ok((await names(B)).length===1,'gleiches Feld: keine Kopie',await names(B));
 await A.evaluate(()=>cloudNow());await A.waitForTimeout(2000);ok(await T(A,()=>S.trips.find(x=>x.id==='t1').notes)==='Von Ben','A übernimmt');
 // 5: Löschen auf B, Änderung auf A
 await off(B);await T(B,()=>{const t=S.trips.find(x=>x.id==='t1');delete (t.days[0].tix||{})['kettenöl'];t.days[0].acc.name='Hotel Post';saveLocal()});
 await T(A,()=>{const t=S.trips.find(x=>x.id==='t1');(t.days[0].tix=t.days[0].tix||{})['flickzeug']={m:'zug',s:'offen'};t.days[1].km=55;save()});await A.waitForTimeout(2500);
 await on(B);const d=trips.t1.data;
 ok(Object.keys(d.days[0].tix||{}).join()==='flickzeug','Löschen bleibt, neuer Eintrag von A bleibt',d.days[0].tix);
 ok(d.days[0].acc.name==='Hotel Post'&&d.days[1].km===55,'Änderungen beider Seiten in verschiedenen Tagen',[d.days[0].acc.name,d.days[1].km]);
 // 6: Tag löschen auf A, anderen Tag ändern auf B
 await A.evaluate(()=>cloudNow());await A.waitForTimeout(2000);
 await off(B);await T(B,()=>{const t=S.trips.find(x=>x.id==='t1');t.days[0].note='Frühstück 7 Uhr';saveLocal()});
 const gone=await A.evaluate(()=>S.trips.find(x=>x.id==='t1').days[2].id),nBefore=await A.evaluate(()=>S.trips.find(x=>x.id==='t1').days.length);await T(A,()=>{const t=S.trips.find(x=>x.id==='t1');t.days.splice(2,1);save()});await A.waitForTimeout(2500);
 await on(B);ok(trips.t1.data.days.length===nBefore-1&&!trips.t1.data.days.some(d=>d.id===gone)&&trips.t1.data.days[0].note==='Frühstück 7 Uhr','Tag gelöscht + Notiz übernommen',trips.t1.data.days.map(x=>x.note));
 // 7: ältere Installation ohne Basis
 await A.evaluate(()=>cloudNow());await A.waitForTimeout(2000);
 await off(B);await T(B,()=>{BASE={};localStorage.removeItem(BASEK);const t=S.trips.find(x=>x.id==='t1');(t.days[0].tix=t.days[0].tix||{})['sonnencreme']={m:'zug',s:'offen'};saveLocal()});
 await T(A,()=>{const t=S.trips.find(x=>x.id==='t1');t.name='Alpen 2027';save()});await A.waitForTimeout(2500);
 await on(B);ok(trips.t1.data.name==='Alpen 2027'&&!!(trips.t1.data.days[0].tix||{})['sonnencreme'],'ohne Basis: beides übernommen',[trips.t1.data.name,trips.t1.data.days[0].tix]);
 ok((await names(A)).length===1&&(await names(B)).length===1,'nirgends Kopien',[await names(A),await names(B)]);
 const bs=await B.evaluate(()=>localStorage.getItem(BASEK).length),ts=await B.evaluate(()=>localStorage.getItem(LS).length);console.log('Speicher Basis/Daten',bs,ts);
 console.log(pass+' bestanden, '+fail+' fehlgeschlagen');
 await b.close();srv.close()});
