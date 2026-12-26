/* Radpack-Test: reisetage – Aufruf: node tests/reisetage.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const os=require('os');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
/* ---- nachgebautes Backend ---- */
const users={},pending={};let trips={},members=[],profiles={};let n=0;
const auth=a=>{a=JSON.parse(a);const e=a.email.toLowerCase();
 if(a.op==='signup'){if(!users[e])pending[e]={id:'u'+(++n),email:e,pw:a.password};return '{}'}
 if(a.op==='verify'){if(a.token!=='123456')return JSON.stringify({error:{code:'otp_expired',message:'x'}});if(pending[e]){users[e]=pending[e];delete pending[e]}return JSON.stringify({user:{id:users[e].id,email:e}})}
 if(a.op==='login'){if(pending[e])return JSON.stringify({error:{code:'email_not_confirmed',message:'x'}});const u=users[e];if(!u||u.pw!==a.password)return JSON.stringify({error:{code:'invalid_credentials',message:'x'}});return JSON.stringify({user:{id:u.id,email:e}})}
 if(a.op==='setpw'){users[e].pw=a.password;return '{}'}
 if(a.op==='session')return JSON.stringify({user:{id:users[e].id,email:e}})};
const confirmMail=e=>{e=e.toLowerCase();if(pending[e]){users[e]=pending[e];delete pending[e]}};
const isMem=(u,id)=>u&&trips[id]&&(trips[id].owner===u.id||members.some(m=>m.trip_id===id&&m.email===u.email.toLowerCase()));
const f=(q,row)=>q.filters.every(([k,v])=>row[k]===v);
const db=s=>{const q=JSON.parse(s),u=q.user,out=(data,error=null)=>JSON.stringify({data,error});if(!u)return out(null,{code:'42501',message:'permission denied'});
 if(q.table==='trips'){
  if(q.op==='select')return out(Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t)).map(t=>JSON.parse(JSON.stringify(t))));
  if(q.op==='insert'){const p=q.payload;if(trips[p.id])return out(null,{code:'23505',message:'duplicate key'});trips[p.id]={id:p.id,data:p.data,version:1,owner:u.id};const r={version:1,owner:u.id};return out(q.single?r:[r])}
  if(q.op==='update'){const r=Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t));r.forEach(t=>{t.data=q.payload.data;t.version++});return out(r.map(t=>({version:t.version})))}
  if(q.op==='delete'){Object.values(trips).filter(t=>t.owner===u.id&&f(q,t)).forEach(t=>{delete trips[t.id];members=members.filter(m=>m.trip_id!==t.id)});return out(null)}}
 if(q.table==='trip_members'){
  if(q.op==='select')return out(members.filter(m=>isMem(u,m.trip_id)&&f(q,m)).map(m=>({trip_id:m.trip_id,email:m.email})));
  if(q.op==='insert'){const p=q.payload;if(!trips[p.trip_id]||trips[p.trip_id].owner!==u.id)return out(null,{code:'42501',message:'row-level security'});if(members.some(m=>m.trip_id===p.trip_id&&m.email===p.email))return out(null,{code:'23505',message:'dup'});members.push({trip_id:p.trip_id,email:p.email});return out(null)}
  if(q.op==='delete'){members=members.filter(m=>!(f(q,m)&&(trips[m.trip_id]?.owner===u.id||m.email===u.email.toLowerCase())));return out(null)}}
 if(q.table==='profiles'){const shares=p=>p.id===u.id||Object.values(trips).some(t=>isMem(u,t.id)&&(t.owner===p.id||members.some(m=>m.trip_id===t.id&&m.email===p.email)));
  if(q.op==='select')return out(Object.values(profiles).filter(shares).map(p=>JSON.parse(JSON.stringify(p))));
  if(q.op==='upsert'){if(q.payload.id!==u.id)return out(null,{code:'42501',message:'rls'});profiles[u.id]={id:u.id,email:u.email.toLowerCase(),fig:q.payload.fig,nick:q.payload.nick};return out(null)}}};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8781,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const dev=async name=>{const ctx=await b.newContext();const pg=await ctx.newPage();pg.errs=[];pg.on('pageerror',e=>pg.errs.push(e.message));pg.on('dialog',d=>{pg.lastDialog=d.message();d.accept()});
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',auth);await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));
  await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());await pg.goto('http://localhost:8781/');return pg};
 const st=pg=>pg.evaluate(()=>({trips:S.trips.map(t=>({name:t.name,todos:t.todos.map(x=>x.text)})),sync:S.sync,cst:CST,user:USER&&USER.email}));
 
 const konto=async pg=>{await pg.waitForFunction(()=>typeof AUTHOK!=='undefined'&&AUTHOK);if(await pg.evaluate(()=>document.documentElement.classList.contains('locked')))return; /* ohne Anmeldung: Anmeldeseite statt Leiste */await pg.click('.tabs a[data-pg=acct]');await pg.waitForSelector('#pgAcct:not([hidden])')};
 const sheet=async pg=>{await pg.click('.tabs a[data-pg=trips]');await pg.click('.trow.on .more');await pg.waitForSelector('#mTrip:not([hidden])')};
 const home=async pg=>{await pg.click('.tabs a[data-go=tour]')};
 const signup=async(pg,email)=>{await konto(pg);if(!(await pg.$('#lpage')))await pg.click('[data-act="a-login"]');await pg.click('[data-mode="signup"]');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='aEmail');await pg.fill('#aEmail',email);await pg.fill('#aPw','Geheim123!');await pg.fill('#aPw2','Geheim123!');await pg.click('#aBody .btn.primary');
  await pg.waitForSelector('[data-act="a-resend"]');await pg.click('#aBody .btn.primary');await pg.fill('#aEmail',email);await pg.fill('#aPw','Geheim123!');await pg.click('#aBody .btn.primary');await pg.waitForSelector('.aerr');const e=await pg.textContent('.aerr');
  confirmMail(email);await pg.click('#aBody .btn.primary');await pg.fill('#aEmail',email);await pg.fill('#aPw','Geheim123!');await pg.click('#aBody .btn.primary');await pg.waitForFunction(()=>document.getElementById('mAuth').hidden&&!document.getElementById('lpage'));await home(pg);return e};
 const addTodo=async(pg,x)=>{await pg.fill('#todoIn',x);await pg.click('[data-act="todo-add"]')};
 const idle=pg=>pg.waitForTimeout(2600);
 const A=await dev('A');const trip={id:'trip02',name:'Transalp',start:'2027-07-09',persons:4,days:[{id:'d0',type:'travel',from:'München',to:'Garmisch',note:'Treffpunkt Hbf',acc:{name:'Hotel Zugspitze',status:'gebucht',pp:60}},{id:'d1',type:'ride',from:'Garmisch',to:'Imst',km:78,up:1450,dn:1200},{id:'d2',type:'ride',from:'Imst',to:'Nauders',km:72,up:1300,dn:1100},{id:'d3',type:'travel',from:'Nauders',to:'München'}],todos:[]};
 fs.writeFileSync(path.join(os.tmpdir(),'tx.json'),JSON.stringify(trip));await A.setInputFiles('#fileImp',path.join(os.tmpdir(),'tx.json'));await A.waitForTimeout(300);
 chk('Leiste ohne Reisetage',(await A.$$('#rail .day.travel')).length===0&&(await A.$$('#rail .day.ride')).length===2);
 const rows=()=>A.$$eval('#naechte .nrow',x=>x.map(e=>(e.classList.contains('xrow')?'X:':'N:')+e.querySelector('.dd').textContent+' '+e.querySelector('.tx b').textContent));
 chk('Liste: Anreise, Nächte, Rückreise',JSON.stringify(await rows())===JSON.stringify(['X:Fr9 Anreise','N:Fr9 Hotel Zugspitze','N:Sa10 Unterkunft suchen','N:So11 Unterkunft suchen','X:Mo12 Rückreise']),await rows());
 chk('Route: Summe unter der Karte',(await A.textContent('#route .rsum')).replace(/\s+/g,' ').trim()==='2 Etappen · 150,0 km · bergauf 2.750 hm · bergab 2.300 hm',await A.textContent('#route .rsum'));
 chk('Gesamt mit ↘ hm',/2\.300 hm/.test(await A.textContent('#rSide')),await A.textContent('#rSide'));
 chk('Statistik zählt nur Nächte',/^1gebucht0angefragt2offen/.test((await A.textContent('.nstat')).replace(/\s/g,'')),await A.textContent('.nstat'));
 await A.click('#naechte .xrow');await A.waitForSelector('#mDay:not([hidden])');await A.click('[data-act=tx][data-v=zug]');await A.click('[data-act=tx][data-v=gebucht]');await A.fill('#dTixN','ICE 8:12');await A.click('[data-act=d-save]');
 chk('lokal: eigener Eintrag',JSON.stringify(await A.evaluate(()=>cur().days[0].tix))==='{"ich":{"m":"zug","s":"gebucht","n":"ICE 8:12"}}',await A.evaluate(()=>cur().days[0].tix));
 chk('Zeile zeigt Zug + gebucht',(await A.getAttribute('#naechte .xrow .mode','aria-label'))==='Zug'&&!!(await A.$('#naechte .xrow .tl.ok'))&&!(await A.$('#naechte .st')));
 await A.click('#tName');chk('Menü offen',!!await A.$('#pMenu'));chk('Menü: Reise mit Haken',!!await A.$('#pMenu [data-id=trip02] .ck svg'));
 await A.mouse.click(5,300);chk('Klick daneben schließt',!await A.$('#pMenu'));
 await A.click('#tName');await A.click('#pMenu [data-act=pg-trips]');chk('Alle Reisen öffnet Seite',await A.evaluate(()=>PG)==='trips');await home(A);
 await A.evaluate(()=>{const t=cur();t.days.shift();t.start='2027-07-10';save();render()});
 chk('+ Anreise angeboten',!!await A.$('[data-act=add-trv][data-v=a]'));await A.click('[data-act=add-trv][data-v=a]');await A.waitForSelector('#mDay:not([hidden])');await A.locator('[data-act=d-cancel]').first().dispatchEvent('click');
 chk('+ Anreise: davor eingefügt, Etappen bleiben am Datum',JSON.stringify(await A.evaluate(()=>[cur().start,cur().days[0].type,dayDate(cur(),1)]))==='["2027-07-09","travel","2027-07-10"]',await A.evaluate(()=>[cur().start,cur().days[0].type,dayDate(cur(),1)]));
 chk('kein + Rückreise (gibt es schon)',!await A.$('[data-act=add-trv][data-v=r]'));
 await signup(A,'anna@x.de');await idle(A);
 await sheet(A);await A.click('[data-act="ts-mem"]');await A.waitForSelector('#mEmail');await A.fill('#mEmail','ben@x.de');await A.click('#mBody .btn.primary');await A.waitForTimeout(500);await A.locator('[data-act="m-cancel"]').first().dispatchEvent('click');await home(A);
 const B=await dev('B');await signup(B,'ben@x.de');await idle(B);await B.evaluate(()=>{S.active='trip02';render()});
 await A.click('#naechte .xrow');await A.click('[data-act=tx][data-v=zug]');await A.click('[data-act=tx][data-v=offen]');await A.click('[data-act=d-save]');await idle(A);await B.evaluate(()=>cloudNow());await idle(B);
 await B.click('#naechte .xrow');await B.waitForSelector('#mDay:not([hidden])');
 chk('B sieht Anna in „Die anderen“',/anna/.test(await B.textContent('#dBody .tix .grp')),await B.textContent('#dBody .tix'));
 await B.click('[data-act=tx][data-v=auto]');chk('Auto: kein Ticket-Schalter',!await B.$('[data-act=tx][data-v=gebucht]'));await B.click('[data-act=d-save]');
 await idle(A);await idle(B);await A.evaluate(()=>cloudNow());await B.evaluate(()=>cloudNow());await idle(A);await idle(B);await A.evaluate(()=>cloudNow());await idle(A);
 const tx=pg=>pg.evaluate(()=>JSON.stringify(S.trips.find(t=>t.id==='trip02').days[0].tix));
 chk('A hat beide Einträge',/"anna@x.de":\{"m":"zug","s":"offen"\}/.test(await tx(A))&&/"ben@x.de":\{"m":"auto"/.test(await tx(A)),await tx(A));
 chk('B gleich wie A',(await tx(B))===(await tx(A)),[await tx(B)]);
 chk('A: zwei Figuren mit Abzeichen',(await A.$$('#naechte .xrow .pp>span')).length===4,(await A.$$('#naechte .xrow .pp>span')).length);
 chk('A: Bens Abzeichen Auto',!!await A.$('#naechte .xrow .pp i.sf'));
 const last=pg=>pg.locator('#naechte .xrow').last();
 await last(A).click();await A.click('[data-act=tx][data-v=zug]');await A.click('[data-act=tx][data-v=gebucht]');
 await last(B).click();await B.click('[data-act=tx][data-v=rad]');await A.click('[data-act=d-save]');await B.click('[data-act=d-save]');
 for(let k=0;k<3;k++){await idle(A);await idle(B);await A.evaluate(()=>cloudNow());await B.evaluate(()=>cloudNow())}await idle(A);await idle(B);
 const tr=pg=>pg.evaluate(()=>{const t=S.trips.find(t=>t.id==='trip02');return JSON.stringify(t.days[t.days.length-1].tix)});
 chk('gleichzeitig: beide Einträge bei A',(await tr(A))==='{"anna@x.de":{"m":"zug","s":"gebucht"},"ben@x.de":{"m":"rad","s":"offen"}}',await tr(A));
 chk('gleichzeitig: B gleich',(await tr(B))===(await tr(A)),await tr(B));
 chk('keine Kopie der Reise',(await A.evaluate(()=>S.trips.length))===1&&(await B.evaluate(()=>S.trips.length))===1);
 /* 8.75: Neustart, nur eigene Fahrkarten – Mitfahrende kommen allein aus trip_members (liegen nicht auf dem Gerät); Figuren müssen ohne weiteres Neuzeichnen erscheinen */
 const ohneBen=x=>{const o={};for(const k in x)if(k!=='ben@x.de')o[k]=x[k];return o};
 await A.evaluate(()=>{cur().days.forEach(d=>{if(d.tix)d.tix=Object.fromEntries(Object.entries(d.tix).filter(([k])=>k!=='ben@x.de'))});save()});
 Object.values(trips).forEach(t=>t.data.days.forEach(d=>{if(d.tix)d.tix=ohneBen(d.tix)}));
 await A.reload();await A.waitForSelector('#naechte .xrow',{state:'attached'});const vor=(await A.$$('#naechte .xrow .pp>span')).length;
 const fig=await A.waitForFunction(()=>document.querySelectorAll('#naechte .xrow .pp>span').length===4,null,{timeout:15000}).then(()=>true,()=>false);
 chk('Neustart ohne fremde Fahrkarten: Figuren erscheinen nach dem Laden der Mitfahrenden',fig,{vor,nach:(await A.$$('#naechte .xrow .pp>span')).length});
 chk('… Ben dabei, noch nichts eingetragen',(await A.$$eval('#naechte .xrow .pp>span',x=>x.filter(e=>/noch nichts eingetragen/.test(e.title)).length))===2,await A.$$eval('#naechte .xrow .pp>span',x=>x.map(e=>e.title)));
 chk('Keine Skriptfehler',!A.errs.length&&!B.errs.length,[A.errs,B.errs]);
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
