/* Radpack-Test: abhaken – gleichzeitiges Abhaken mehrerer Personen geht nicht verloren (8.44)
   Aufruf: node tests/abhaken.test.js (Playwright + Chromium nötig). Das Hochladen wird im nachgebauten Supabase angehalten,
   damit „Häkchen während des Hochladens“ zuverlässig nachgestellt wird. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const U={a:{id:'u1',email:'anna@x.de'},b:{id:'u2',email:'ben@x.de'}};
const trips={t1:{id:'t1',owner:'u1',version:1,data:{id:'t1',name:'Alpen',start:'2027-06-01',tent:true,tents:1,days:[{type:'ride',from:'A',to:'B',km:10,acc:{}}],
 pack:{'*':{seed:1,items:[{id:'s1',t:'Kocher',g:300,who:'anna@x.de'},{id:'s2',t:'Pumpe',g:100,who:'ben@x.de'}],tents:[{id:'z1',t:'Zelt',p:[{id:'z1a0',t:'Innenzelt',who:'anna@x.de'},{id:'z1a1',t:'Gestänge',who:'ben@x.de'}]}]}}}}};
const members=[{trip_id:'t1',email:'ben@x.de',invited_by:'u1',created_at:'2026-01-01T00:00:00Z'}];
let hold=null;/* hold={user,op}: diese Anfrage wartet, bis hold.go() aufgerufen wird */
const isMem=(u,id)=>trips[id]&&(trips[id].owner===u.id||members.some(m=>m.trip_id===id&&m.email===u.email));
const f=(q,r)=>q.filters.every(([k,v])=>r[k]===v);
const db=async s=>{const q=JSON.parse(s),u=q.user,out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(hold&&!hold.go&&u&&u.id===hold.user&&q.table==='trips'&&q.op===hold.op)await new Promise(r=>hold.go=r);
 if(q.table==='trips'){if(q.op==='select')return out(Object.values(trips).filter(t=>isMem(u,t.id)).map(t=>JSON.parse(JSON.stringify(t))));
  if(q.op==='insert'){const p=q.payload;if(trips[p.id])return out(null,{code:'23505',message:'duplicate'});trips[p.id]={id:p.id,data:JSON.parse(JSON.stringify(p.data)),version:1,owner:u.id};const r={version:1,owner:u.id};return out(q.single?r:[r])}
  if(q.op==='update'){const r=Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t));r.forEach(t=>{t.data=JSON.parse(JSON.stringify(q.payload.data));t.version++});return out(r.map(t=>({version:t.version})))}}
 if(q.table==='trip_members'&&q.op==='select')return out(members.filter(m=>isMem(u,m.trip_id)&&f(q,m)));
 return out([])};
let pass=0,fail=0;const chk=(m,c,x)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m+(c?'':' '+JSON.stringify(x)))};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8766,async()=>{
 const b=await chromium.launch();try{
 const dev=async who=>{const ctx=await b.newContext();const pg=await ctx.newPage();pg.on('pageerror',e=>console.log('ERR',e.message));
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>'{}');await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(u=>{if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.clear();localStorage.setItem('fake-sb-session',JSON.stringify({user:u}))}},U[who]);return pg};
 const A=await dev('a'),B=await dev('b');await Promise.all([A.goto('http://localhost:8766/'),B.goto('http://localhost:8766/')]);
 for(const p of [A,B])await p.waitForFunction(()=>S.trips.some(t=>t.id==='t1')&&CST==='ok');
 const T1="S.trips.find(x=>x.id==='t1')";
 /* Häkchen setzen; push=false: ohne Hochladen (wie „noch in der 1,5-s-Wartezeit“) */
 const tick=(pg,id,push)=>pg.evaluate(([id,push,T1])=>{const t=eval(T1);pEdit(t,e=>{e.ok=Object.assign(e.ok||{},{[id]:1})});if(!push)clearTimeout(PUSHT)},[id,push,T1]);
 const held=()=>new Promise(r=>{const w=()=>hold&&hold.go?r():setTimeout(w,20);w()});
 const synced=pg=>pg.waitForFunction(T1=>CST==='ok'&&cloudClean(eval(T1)),T1);
 const okOf=k=>Object.keys(((trips.t1.data.pack||{})[k]||{}).ok||{}).sort().join();

 /* 1: Ben hakt ab, während sein Hochladen läuft, hakt er noch eins ab; Anna hakt gleichzeitig ab */
 hold={user:'u2',op:'update'};await tick(B,'i1',true);await held();
 await tick(B,'i2',false);hold.go();hold=null;await B.waitForFunction(()=>CST==='ok');await B.evaluate(()=>clearTimeout(PUSHT));
 chk('Häkchen während des Hochladens gilt noch als ungespeichert',await B.evaluate(T1=>!cloudClean(eval(T1)),T1));
 await A.evaluate(()=>cloudNow());await A.waitForFunction(()=>CST==='ok');await tick(A,'j1',true);await synced(A);
 await B.evaluate(()=>cq(cloudPush));await synced(B);
 chk('Häkchen während des Hochladens bleibt nach gleichzeitigem Häkchen von Anna',okOf('ben@x.de')==='i1,i2',okOf('ben@x.de'));
 chk('Annas Häkchen bleibt',okOf('anna@x.de')==='j1',okOf('anna@x.de'));
 await A.evaluate(()=>cloudNow());await synced(A);
 chk('Beide Geräte zeigen danach alle Häkchen',await A.evaluate(T1=>Object.keys(eval(T1).pack['ben@x.de'].ok).sort().join(),T1)==='i1,i2'&&await B.evaluate(T1=>Object.keys(eval(T1).pack['anna@x.de'].ok).join(),T1)==='j1');

 /* 2: Gemeinsames gleichzeitig abhaken: Anna den Kocher und das Innenzelt, Ben die Pumpe und das Gestänge (während Bens Hochladen) */
 const sok=(pg,z,id,push)=>pg.evaluate(([z,id,push,T1])=>{const t=eval(T1);pShared(t,s=>{const x=z?s.tents.find(y=>y.id===z).p.find(p=>p.id===id):s.items.find(y=>y.id===id);x.ok=1});if(!push)clearTimeout(PUSHT)},[z,id,push,T1]);
 hold={user:'u2',op:'update'};await sok(B,'','s2',true);await held();await sok(B,'z1','z1a1',false);hold.go();hold=null;await B.waitForFunction(()=>CST==='ok');await B.evaluate(()=>clearTimeout(PUSHT));
 await A.evaluate(()=>cloudNow());await A.waitForFunction(()=>CST==='ok');await sok(A,'','s1',false);await sok(A,'z1','z1a0',true);await synced(A);
 await B.evaluate(()=>cq(cloudPush));await synced(B);
 const sh=trips.t1.data.pack['*'],okS=sh.items.filter(x=>x.ok).map(x=>x.id).join(),okZ=sh.tents[0].p.filter(x=>x.ok).map(x=>x.id).join();
 chk('Gemeinsame Sachen: beide Häkchen bleiben',okS==='s1,s2',okS);chk('Zeltteile: beide Häkchen bleiben',okZ==='z1a0,z1a1',okZ);

 /* 3: Abhaken nimmt nichts anderes mit: Abwählen auf der einen, Abhaken auf der anderen Seite */
 await A.evaluate(()=>cloudNow());await synced(A);await B.evaluate(()=>cloudNow());await synced(B);
 await B.evaluate(T1=>{const t=eval(T1);pEdit(t,e=>{delete e.ok.i1});clearTimeout(PUSHT)},T1);
 await tick(A,'j2',true);await synced(A);await B.evaluate(()=>cq(cloudPush));await synced(B);
 chk('Abwählen bei Ben und Abhaken bei Anna gleichzeitig: beides bleibt',okOf('ben@x.de')==='i2'&&okOf('anna@x.de')==='j1,j2',[okOf('ben@x.de'),okOf('anna@x.de')]);

 /* 4: Neue Reise: Änderung während des ersten Hochladens wird nachgeladen statt als gespeichert zu gelten */
 const nid=await A.evaluate(()=>{const t=fixTrip(Object.assign(newTrip(),{name:'Neu',start:'2027-08-01'}));S.trips.push(t);cloudWant(t);saveLocal();return t.id});
 hold={user:'u1',op:'insert'};await A.evaluate(()=>{cq(cloudPush)});await held();
 await A.evaluate(id=>{const t=S.trips.find(x=>x.id===id);t.notes='Während des Hochladens';saveLocal()},nid);hold.go();hold=null;
 await A.waitForFunction(()=>CST==='ok');
 chk('Neue Reise: Änderung während des ersten Hochladens gilt als ungespeichert',await A.evaluate(id=>!cloudClean(S.trips.find(x=>x.id===id)),nid));
 await A.evaluate(()=>cq(cloudPush));await A.waitForFunction(id=>CST==='ok'&&cloudClean(S.trips.find(x=>x.id===id)),nid);
 chk('Neue Reise: Änderung landet in der Cloud',trips[nid]&&trips[nid].data.notes==='Während des Hochladens',trips[nid]&&trips[nid].data.notes);
 }catch(e){console.log('❌ Abbruch',e.message);fail++}
 console.log(pass+' bestanden, '+fail+' fehlgeschlagen');await b.close();srv.close()});
