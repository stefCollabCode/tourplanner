/* Radpack-Test: offline – unterwegs ohne oder mit schlechtem Netz (8.49)
   Aufruf: node tests/offline.test.js (Playwright + Chromium nötig).
   Teil 1 (Service Worker, nachgebautes Supabase als supabase.js ausgeliefert): Start ohne Netz, Eingaben bleiben über Neustarts,
   hängendes Netz → gespeicherte Fassung nach ~3 s, späte Antwort wird trotzdem gespeichert.
   Teil 2 (echtes supabase.js, Supabase-Adressen nachgebaut): abgelaufener Zugang ohne Netz → angemeldet bleiben, später abgleichen;
   gescheitertes Erneuern → keine Abfrage ohne Anmeldung (Reisen verschwanden sonst); echte Abmeldung; hängende Anfrage bricht ab. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
let pass=0,fail=0;const chk=(m,c,x)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m+(c?'':' '+JSON.stringify(x)))};
const T="S.trips.find(x=>x.id==='t1')",LSK='bikepacking-planer-v2';
/* Server: fake=true liefert das nachgebaute Supabase als supabase.js; DELAY verzögert jede Antwort, PATCH ersetzt Dateien */
let DELAY=0,FAKEMODE=true;const PATCH={};
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const go=()=>{
  if(u==='/supabase.js'&&FAKEMODE){r.setHeader('content-type','application/javascript');r.end(FAKE);return}
  fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}
   if(/\.js$/.test(u))r.setHeader('content-type','application/javascript');if(u==='/'||/\.html$/.test(u))r.setHeader('content-type','text/html');
   if(PATCH[u])d=PATCH[u](String(d));r.end(d)})};DELAY?setTimeout(go,DELAY):go()});
srv.listen(8791,async()=>{const b=await chromium.launch();try{
 /* ---------- Teil 1: Service Worker ---------- */
 {let OFF=false;const trips={t1:{id:'t1',owner:'u1',version:1,data:{id:'t1',name:'Alpen',start:'2027-06-01',notes:'',days:[{id:'d1',type:'ride',from:'A',to:'B',km:10,acc:{}},{id:'d2',type:'ride',from:'B',to:'C',km:20,acc:{}}]}}},packs={};
  const db=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});if(OFF)throw new TypeError('Failed to fetch');
   if(q.table==='trips'){if(q.op==='select')return out(Object.values(trips).map(t=>JSON.parse(JSON.stringify(t))));
    if(q.op==='update'){const r=Object.values(trips).filter(t=>q.filters.every(([k,v])=>t[k]===v));r.forEach(t=>{t.data=JSON.parse(JSON.stringify(q.payload.data));t.version++});return out(r.map(t=>({version:t.version})))}}
   if(q.table==='packs'){if(q.op==='upsert'){packs[q.payload.id]=q.payload;return out(null)}if(q.op==='select')return out(Object.values(packs))}
   return out([])};
  const ctx=await b.newContext({viewport:{width:390,height:844}});await ctx.exposeFunction('__sb',db);await ctx.exposeFunction('__auth',()=>'{}');
  await ctx.route(/nominatim|amazonaws|komoot|openstreetmap/,rt=>rt.abort());
  await ctx.addInitScript(()=>{if(!localStorage.getItem('seeded')){localStorage.clear();localStorage.setItem('seeded',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:{id:'u1',email:'anna@x.de'}}))}});
  const open=async()=>{const pg=await ctx.newPage();pg.on('pageerror',e=>console.log('ERR',e.message));return pg};
  let pg=await open();await pg.goto('http://localhost:8791/');
  await pg.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:15000}).catch(()=>pg.reload());
  await pg.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:15000});await pg.waitForFunction(T=>eval(T)&&CST==='ok',T);
  await pg.evaluate(()=>tplSet({items:[{id:'i1',t:'Hose',c:'Kleidung',m:'b',n:1,g:300},{id:'i2',t:'Jacke',c:'Kleidung',m:'b',n:1,g:400}]}));await pg.waitForFunction(()=>PK&&!PK.dirty);
  /* ohne Netz eingeben, schließen, ohne Netz neu öffnen */
  OFF=true;await ctx.setOffline(true);
  await pg.evaluate(T=>{const t=eval(T);t.notes='offline geschrieben';pEdit(t,e=>{e.ok=Object.assign(e.ok||{},{i1:1})});save()},T);
  await pg.evaluate(()=>tplSet(Object.assign({},PK.d,{items:PK.d.items.concat([{id:'i3',t:'Mütze',c:'Kleidung',m:'b',n:1,g:50}])})));
  await pg.waitForFunction(()=>CST==='net',null,{timeout:10000}).catch(()=>{});chk('Ohne Netz: Status „Offline“',await pg.evaluate(()=>CST==='net'));
  await pg.close();pg=await open();const ok=await pg.goto('http://localhost:8791/').then(()=>true).catch(()=>false);chk('App startet ohne Netz',ok);
  await pg.waitForFunction(T=>typeof S!=='undefined'&&eval(T),T,{timeout:15000}).catch(()=>{});
  const s=await pg.evaluate(T=>{const t=eval(T);return {n:t.notes,ok:Object.keys(t.pack['anna@x.de'].ok),pk:PK.d.items.length,pc:!!document.querySelector('[data-k="-3"]')}},T).catch(e=>({e:e.message}));
  chk('Eingaben, Häkchen und Vorlage nach Neustart ohne Netz da',s.n==='offline geschrieben'&&s.ok.join()==='i1'&&s.pk===3,s);chk('Packliste ohne Netz sichtbar',s.pc,s);
  trips.t1.data.days[1].acc={status:'gebucht',name:'Hotel Post'};trips.t1.version++;/* jemand anderes bucht inzwischen */
  await pg.evaluate(T=>{const t=eval(T);pEdit(t,e=>{e.ok.i2=1});save()},T);
  OFF=false;await ctx.setOffline(false);await pg.waitForFunction(T=>CST==='ok'&&cloudClean(eval(T))&&PK&&!PK.dirty,T,{timeout:20000}).catch(()=>{});
  const d=trips.t1.data;chk('Netz zurück: alles hochgeladen, fremde Buchung bleibt',d.notes==='offline geschrieben'&&Object.keys(d.pack['anna@x.de'].ok).sort().join()==='i1,i2'&&d.days[1].acc.name==='Hotel Post'&&packs.u1.pack.items.length===3,{n:d.notes,acc:d.days[1].acc});
  /* hängendes Netz: jede Antwort 10 s verzögert → gespeicherte Fassung nach ~3 s */
  await pg.close();DELAY=10000;PATCH['/index.html']=PATCH['/']=x=>x.replace('<body','<body data-neu="1"');pg=await open();const t0=Date.now();pg.goto('http://localhost:8791/').catch(()=>{});
  const shown=await pg.waitForFunction(()=>document.querySelector('#app')&&document.querySelector('#app').children.length>0,null,{timeout:15000}).then(()=>Date.now()-t0).catch(()=>-1);
  chk('Hängendes Netz: App steht nach höchstens 6 s (aus dem Speicher)',shown>0&&shown<6000,shown);
  await pg.waitForTimeout(11000);DELAY=0;await pg.close();
  pg=await open();await ctx.setOffline(true);await pg.goto('http://localhost:8791/');await pg.waitForFunction(()=>typeof S!=='undefined');
  chk('Späte Antwort aus dem Netz wurde trotzdem gespeichert (nächster Start hat die neue Fassung)',await pg.evaluate(()=>document.body.dataset.neu==='1'));
  await ctx.setOffline(false);delete PATCH['/index.html'];delete PATCH['/'];await ctx.close();
  /* ohne gespeicherte Fassung (erster Besuch) wird auf das langsame Netz gewartet statt Fehler */
  const c2=await b.newContext();await c2.exposeFunction('__sb',db);await c2.exposeFunction('__auth',()=>'{}');const p2=await c2.newPage();
  await p2.goto('http://localhost:8791/');await p2.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:15000}).catch(()=>{});
  await p2.evaluate(()=>caches.keys().then(k=>Promise.all(k.map(n=>caches.delete(n)))));DELAY=4500;
  const r2=await p2.reload().then(()=>p2.evaluate(()=>typeof S!=='undefined')).catch(e=>e.message);DELAY=0;
  chk('Ohne gespeicherte Fassung: langsames Netz wird abgewartet',r2===true,r2);await c2.close()}

 /* ---------- Teil 2: echtes supabase.js ---------- */
 FAKEMODE=false;
 const sess=(exp,rt='r1')=>({access_token:'USERTOKEN',token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:rt,user:{id:'u1',email:'anna@x.de',aud:'authenticated'}});
 const now=()=>Math.floor(Date.now()/1000);
 const mk=async(o)=>{const st={net:o.net||'ok',refresh:o.refresh||'ok',hang:false,trip:{id:'t1',name:'Alpen',start:'2027-06-01',notes:'',days:[{id:'d1',type:'ride',from:'A',to:'B',km:10,acc:{}}]},ver:1,anon:0,pend:[]};
  const ctx=await b.newContext({viewport:{width:390,height:844}});await ctx.route(/nominatim|amazonaws|komoot|openstreetmap/,rt=>rt.abort());
  await ctx.route(/supabase\.co/,async rt=>{const rq=rt.request(),u=rq.url(),me=/USERTOKEN/.test(rq.headers()['authorization']||'');
   if(st.net==='off')return rt.abort('internetdisconnected');
   if(/grant_type=refresh_token/.test(u)){if(st.refresh==='abort')return rt.abort('internetdisconnected');
    if(st.refresh==='bad')return rt.fulfill({status:400,contentType:'application/json',body:JSON.stringify({code:400,error_code:'refresh_token_not_found',msg:'Invalid Refresh Token'})});
    return rt.fulfill({contentType:'application/json',body:JSON.stringify(sess(now()+3600,'r2'))})}
   if(/\/auth\/v1\/logout/.test(u))return rt.fulfill({status:204,body:''});
   if(!me)st.anon++;if(st.hang){st.pend.push(rt);return}
   if(/\/rest\/v1\/trips/.test(u)&&rq.method()==='GET')return rt.fulfill({contentType:'application/json',body:JSON.stringify(me?[{id:'t1',data:st.trip,version:st.ver,owner:'u1'}]:[])});
   if(/\/rest\/v1\/trips/.test(u)&&rq.method()==='PATCH'){if(me){st.trip=JSON.parse(rq.postData()).data;st.ver++}return rt.fulfill({contentType:'application/json',body:JSON.stringify(me?[{version:st.ver}]:[])})}
   return rt.fulfill({contentType:'application/json',body:'[]'})});
  const local={trips:[st.trip],active:'t1',sync:{t1:{remote:true,v:1,owner:'u1',h:'x'}},syncUser:'u1'};
  await ctx.addInitScript(([a,l,LSK])=>{if(sessionStorage.getItem('x'))return;sessionStorage.setItem('x',1);localStorage.clear();localStorage.setItem(LSK+'-auth',JSON.stringify(a));if(l)localStorage.setItem(LSK,JSON.stringify(l))},[sess(o.exp),o.local===false?null:local,LSK]);
  const pg=await ctx.newPage();pg.on('pageerror',e=>console.log('ERR',e.message));return {ctx,pg,st}};
 const info=pg=>pg.evaluate(()=>({U:USER&&USER.email,CST,n:S.trips.length,pc:!!document.querySelector('[data-k="-3"]'),acct:!!document.querySelector('#cDot')}));
 {/* abgelaufener Zugang, kein Netz */
  const {ctx,pg,st}=await mk({exp:now()-600,net:'off'});await pg.goto('http://localhost:8791/');await pg.waitForFunction(()=>typeof S!=='undefined');
  let i=await info(pg);chk('Abgelaufener Zugang ohne Netz: sofort angemeldet, Packliste da',i.U==='anna@x.de'&&i.pc,i);
  await pg.waitForFunction(()=>CST==='net',null,{timeout:45000}).catch(()=>{});i=await info(pg);
  chk('… auch nachdem Supabase aufgegeben hat (Status Offline)',i.U==='anna@x.de'&&i.pc&&i.CST==='net',i);
  await pg.evaluate(T=>{const t=eval(T);t.notes='im Funkloch';save()},T);await pg.waitForTimeout(2000);
  chk('… Eingabe bleibt auf dem Gerät',await pg.evaluate(()=>JSON.parse(localStorage.getItem('bikepacking-planer-v2')).trips[0].notes)==='im Funkloch');
  st.net='ok';await pg.evaluate(()=>dispatchEvent(new Event('online')));
  await pg.waitForFunction(T=>CST==='ok'&&cloudClean(eval(T)),T,{timeout:70000}).catch(()=>{});
  chk('Netz zurück: Zugang erneuert, Eingabe in der Cloud',st.trip.notes==='im Funkloch'&&st.anon===0,{n:st.trip.notes,anon:st.anon,i:await info(pg)});await ctx.close()}
 {/* Erneuern scheitert, Datenabfrage käme durch → keine Abfrage ohne Anmeldung, Reisen bleiben */
  const {ctx,pg,st}=await mk({exp:now()+3600});await pg.goto('http://localhost:8791/');await pg.waitForFunction(()=>USER&&CST==='ok',null,{timeout:20000});
  await pg.evaluate(()=>{const k='bikepacking-planer-v2-auth',s=JSON.parse(localStorage.getItem(k));s.expires_at=Math.floor(Date.now()/1000)-10;localStorage.setItem(k,JSON.stringify(s))});
  st.refresh='abort';await pg.evaluate(()=>cloudNow());await pg.waitForFunction(()=>CST!=='busy',null,{timeout:60000}).catch(()=>{});
  const i=await info(pg);chk('Erneuern gescheitert: keine Abfrage ohne Anmeldung, Reise bleibt, Status Offline',st.anon===0&&i.n===1&&i.CST==='net',{anon:st.anon,i});await ctx.close()}
 {/* echte Abmeldung: Anmeldung ungültig → nicht mehr angemeldet (Reisen bleiben auf dem Gerät) */
  const {ctx,pg}=await mk({exp:now()-600,refresh:'bad'});await pg.goto('http://localhost:8791/');
  await pg.waitForFunction(()=>AUTHOK&&!USER,null,{timeout:30000}).catch(()=>{});const i=await info(pg);
  chk('Ungültige Anmeldung (mit Netz): abgemeldet, Reise bleibt sichtbar',!i.U&&i.n===1&&!i.pc,i);await ctx.close()}
 {/* ohne gespeicherte Anmeldung kein vorläufiges Anmelden */
  const {ctx,pg}=await mk({exp:now()-600,net:'off',local:false});await pg.goto('http://localhost:8791/');await pg.waitForFunction(()=>typeof S!=='undefined');
  chk('Neues Gerät ohne früheren Abgleich: nicht vorläufig angemeldet',await pg.evaluate(()=>!USER));await ctx.close()}
 {/* hängende Anfrage bricht nach SBWAIT ab, danach wird weiter hochgeladen */
  const {ctx,pg,st}=await mk({exp:now()+3600});await pg.goto('http://localhost:8791/');await pg.waitForFunction(()=>USER&&CST==='ok',null,{timeout:20000});
  st.hang=true;await pg.evaluate(()=>cloudNow());await pg.waitForTimeout(500);st.hang=false;
  await pg.evaluate(T=>{const t=eval(T);t.notes='nach dem Hänger';save()},T);
  await pg.waitForFunction(T=>CST==='ok'&&cloudClean(eval(T)),T,{timeout:40000}).catch(()=>{});
  chk('Hängende Anfrage blockiert den Abgleich nicht dauerhaft',st.trip.notes==='nach dem Hänger',{n:st.trip.notes,CST:await pg.evaluate(()=>CST)});await ctx.close()}
 }catch(e){console.log('ABBRUCH',e);fail++}finally{await b.close();srv.close();console.log(`${pass} bestanden, ${fail} fehlgeschlagen`)}});
