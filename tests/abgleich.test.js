/* Radpack-Test: abgleich – Aufruf: node tests/abgleich.test.js (Playwright + Chromium nötig) */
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
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8767,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const dev=async name=>{const ctx=await b.newContext();const pg=await ctx.newPage();pg.errs=[];pg.on('pageerror',e=>pg.errs.push(e.message));pg.on('dialog',d=>{pg.lastDialog=d.message();d.accept()});
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',auth);await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));
  await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());await pg.goto('http://localhost:8767/');return pg};
 const st=pg=>pg.evaluate(()=>({trips:S.trips.map(t=>({name:t.name,todos:Object.keys(t.days[0]&&t.days[0].tix||{})})),sync:S.sync,cst:CST,user:USER&&USER.email}));
 const todos=pg=>pg.evaluate(()=>cur()?Object.keys(cur().days[0].tix||{}):[]);
 const konto=async pg=>{await pg.waitForFunction(()=>typeof AUTHOK!=='undefined'&&AUTHOK);if(await pg.evaluate(()=>document.documentElement.classList.contains('locked')))return; /* ohne Anmeldung: Anmeldeseite statt Leiste */await pg.click('.tabs a[data-pg=acct]');await pg.waitForSelector('#pgAcct:not([hidden])')};
 const sheet=async pg=>{await pg.click('.tabs a[data-pg=trips]');await pg.click('.trow.on .more');await pg.waitForSelector('#mTrip:not([hidden])')};
 const home=async pg=>{await pg.click('.tabs a[data-go=tour]')};
 const signup=async(pg,email)=>{await konto(pg);if(!(await pg.$('#lpage')))await pg.click('[data-act="a-login"]');await pg.click('[data-mode="signup"]');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='aEmail');await pg.fill('#aEmail',email);await pg.fill('#aPw','Geheim123!');await pg.fill('#aPw2','Geheim123!');await pg.click('#aBody .btn.primary');
  await pg.waitForSelector('[data-act="a-resend"]');await pg.click('#aBody .btn.primary');await pg.fill('#aEmail',email);await pg.fill('#aPw','Geheim123!');await pg.click('#aBody .btn.primary');await pg.waitForSelector('.aerr');const e=await pg.textContent('.aerr');
  confirmMail(email);await pg.click('#aBody .btn.primary');await pg.fill('#aEmail',email);await pg.fill('#aPw','Geheim123!');await pg.click('#aBody .btn.primary');await pg.waitForFunction(()=>document.getElementById('mAuth').hidden&&!document.getElementById('lpage'));await home(pg);return e};
 const addTodo=async(pg,x)=>{await pg.evaluate(x=>{const d=cur().days[0];d.tix=d.tix||{};d.tix[x.toLowerCase()]={m:'zug',s:'offen'};save();render()},x)};
 const idle=pg=>pg.waitForTimeout(2600);

 // Gerät A: Anna, vorhandene Reise nur lokal
 const A=await dev('A');const trip={id:'trip01',name:'Alpen',start:'2027-06-01',days:[{type:'ride',from:'A',to:'B',km:10},{type:'ride',from:'B',to:'C',km:12}],todos:[]};
 fs.writeFileSync(path.join(os.tmpdir(),'alpen.json'),JSON.stringify(trip));await A.setInputFiles('#fileImp',path.join(os.tmpdir(),'alpen.json'));await A.waitForTimeout(300);
 chk('A: ohne Anmeldung grauer Punkt',await A.evaluate(()=>document.querySelector('#cDot').className)==='cd off');
 const e1=await signup(A,'Anna@X.de');chk('Anmelden vor Bestätigung: Hinweis auf Link',/noch nicht bestätigt/.test(e1),e1);
 await idle(A);chk('A: Hochladen angeboten',/nur auf diesem Gerät/.test(A.lastDialog||''),A.lastDialog);
 chk('A: Reise in der Cloud',!!trips.trip01&&trips.trip01.owner==='u1',trips);chk('A: grüner Punkt',(await st(A)).cst==='ok',(await st(A)).cst);
 chk('A: Konto-Punkt grün',await A.evaluate(()=>document.querySelector('#cDot').className)==='cd ok');
 await sheet(A);chk('A: Blatt mit Mitfahrende',await A.$('[data-act="ts-mem"]')!==null);chk('A: Löschen „für alle“',/für alle/.test(await A.textContent('[data-act="ts-del"]')));
 // Figur zusammenstellen
 await A.locator('[data-act="ts-cancel"]').first().dispatchEvent('click');await konto(A);await A.click('.row[data-act="fig"]');await A.fill('#fNick','  Berg<b>ziege  ');await A.click('[data-k="j"][data-v="rosa"]');await A.click('[data-k="head"][data-v="cap"]');await A.click('[data-k="gl"][data-v="0"]');await A.click('[data-act="f-save"]');await A.waitForTimeout(500);
 chk('A: Spitzname übernommen (Zeichen vor Neuzeichnen)',profiles.u1&&profiles.u1.nick==='Berg<b>ziege',profiles.u1);chk('A: Konto zeigt Spitzname',(await A.textContent('.who b'))==='Berg<b>ziege');chk('A: Figur in der Cloud',profiles.u1&&profiles.u1.fig.j==='rosa'&&profiles.u1.fig.head==='cap'&&profiles.u1.fig.gl===0,profiles);
 await sheet(A);
 // Einladen
 await A.click('[data-act="ts-mem"]');await A.waitForSelector('#mEmail');await A.fill('#mEmail','Ben@X.de');await A.click('#mBody .btn.primary');await A.waitForTimeout(500);
 chk('A: Ben eingeladen (klein geschrieben)',members.some(m=>m.email==='ben@x.de'),members);
 await A.fill('#mEmail','<img src=x onerror=window.PWN=1>@x.de');await A.click('#mBody .btn.primary');await A.waitForTimeout(300);
 await A.locator('[data-act="m-cancel"]').first().dispatchEvent('click');await home(A);
 // Gerät B: Ben
 const B=await dev('B');await signup(B,'ben@x.de');await idle(B);
 chk('B: sieht Annas Reise',(await st(B)).trips.some(t=>t.name==='Alpen'),await st(B));chk('B: kein Hochlade-Dialog (nichts Lokales)',!B.lastDialog,B.lastDialog);
 await sheet(B);chk('B: „Reise verlassen“ statt löschen',/Reise verlassen/.test(await B.textContent('[data-act="ts-del"]')));
 chk('B: Ersteller-Figur ist Annas (rosa)',await B.evaluate(()=>PROF.u1&&PROF.u1.f.j==='rosa'));
 chk('B: Karte zeigt Figur',await B.$('.trow.on .figs>.fig:first-child')!==null);chk('B: Hinweis an Figur',(await B.getAttribute('.trow.on .figs>.fig:first-child','title'))==='Erstellt von Berg<b>ziege');chk('B: Blatt nennt Ersteller',/erstellt von Berg<b>ziege/.test(await B.textContent('#tsSub')),await B.textContent('#tsSub'));
 await B.locator('[data-act="ts-cancel"]').first().dispatchEvent('click');await B.click('.trow.on .figs>.fig:first-child');chk('B: Antippen der Figur zeigt Spitzname',(await B.textContent('#toast'))==='Erstellt von Berg<b>ziege');chk('B: Antippen öffnet keine Reise',await B.evaluate(()=>PG==='trips'));await home(B);
 // B bearbeitet, A holt ab
 await addTodo(B,'Zugtickets');await idle(B);chk('Cloud: Version 2',trips.trip01.version===2,trips.trip01.version);
 await A.evaluate(()=>cloudNow());await A.waitForTimeout(800);chk('A: sieht Bens Aufgabe',(await todos(A)).includes('zugtickets'),await todos(A));
 // Konflikt: A ändert und lädt hoch, B ändert ohne vorher abzuholen
 await A.evaluate(()=>{clearInterval});await addTodo(A,'Ersatzschlauch');await idle(A);
 await B.evaluate(()=>{const d=cur().days[0];d.tix=d.tix||{};d.tix['kettenöl']={m:'zug',s:'offen'};save()});await idle(B);await B.waitForTimeout(800);
 const sb=await st(B);chk('B: Konflikt → keine Kopie',!sb.trips.some(t=>/meine Fassung/.test(t.name)),sb.trips);
 chk('B: Reise hat beide Aufgaben',sb.trips.some(t=>t.name==='Alpen'&&t.todos.includes('ersatzschlauch')&&t.todos.includes('kettenöl')),sb.trips);
 chk('Cloud: beide Aufgaben',['ersatzschlauch','kettenöl'].every(x=>Object.keys(trips.trip01.data.days[0].tix||{}).includes(x)),trips.trip01.data.days[0]);
 chk('A: bekommt Bens Aufgabe',(await A.evaluate(async()=>{await cloudPull();return Object.keys(cur().days[0].tix||{})})).includes('kettenöl'));
 // Ben will einladen: nicht erlaubt (Mitglied)
 chk('B: Mitglied kann nicht einladen (Regel)',JSON.parse(db(JSON.stringify({table:'trip_members',op:'insert',payload:{trip_id:'trip01',email:'c@x.de'},filters:[],user:{id:'u2',email:'ben@x.de'}}))).error!==null);
 // Anna entfernt Ben → Reise verschwindet bei Ben
 await sheet(A);await A.click('[data-act="ts-mem"]');await A.waitForSelector('[data-act="m-del"]');await A.click('[data-act="m-del"][data-email="ben@x.de"]');await A.waitForTimeout(400);await A.locator('[data-act="m-cancel"]').first().dispatchEvent('click');await home(A);
 await B.evaluate(()=>cloudNow());await B.waitForTimeout(800);chk('B: Reise nach Entfernen weg',!(await st(B)).trips.some(t=>t.name==='Alpen'),(await st(B)).trips);
 // Neu laden: Anmeldung bleibt, Daten bleiben
 await A.reload();await A.waitForTimeout(1500);chk('A: nach Neuladen angemeldet und abgeglichen',(await st(A)).user==='anna@x.de'&&(await st(A)).cst==='ok',await st(A));
 // Offline-Bearbeitung
 await A.context().setOffline(true);await addTodo(A,'Offline-Notiz');await idle(A);
 await A.context().setOffline(false);await A.evaluate(()=>dispatchEvent(new Event('online')));await A.waitForTimeout(1500);
 chk('A: Offline-Änderung später hochgeladen',Object.keys(trips.trip01.data.days[0].tix||{}).includes('offline-notiz'));
 // Abmelden
 await konto(A);await A.click('[data-act="a-out"]');await A.waitForTimeout(800);
 chk('A: nach Abmelden keine Cloud-Reisen mehr auf dem Gerät',(await st(A)).trips.length===0,(await st(A)).trips);
 await A.waitForSelector('#lpage #aEmail');chk('A: nach Abmelden direkt die Anmeldemaske',!(await A.isVisible('.tabs'))&&(await A.textContent('#aTitle'))==='Anmelden');
 // Falsches Passwort
 await A.fill('#aEmail','anna@x.de');await A.fill('#aPw','falsch');await A.click('#aBody .btn.primary');await A.waitForSelector('.aerr');
 chk('Falsches Passwort: deutsche Meldung',(await A.textContent('.aerr'))==='E-Mail oder Passwort falsch.');
 await A.fill('#aPw','Geheim123!');await A.click('#aBody .btn.primary');await A.waitForTimeout(1200);chk('A: erneut angemeldet, Reise wieder da',(await st(A)).trips.some(t=>t.name==='Alpen'));
 // Passwort vergessen: Link öffnet die App → neues Passwort festlegen
 await A.evaluate(()=>__fakeRecovery('anna@x.de'));await A.waitForSelector('#mAuth:not([hidden]) #aPw2');chk('Passwort-Link öffnet „Neues Passwort“',(await A.textContent('#aTitle'))==='Neues Passwort');
 await A.waitForFunction(()=>document.activeElement&&document.activeElement.id==='aPw');await A.fill('#aPw','neuesPW99!x');await A.fill('#aPw2','neuesPW99!x');await A.click('#aBody .btn.primary');await A.waitForFunction(()=>document.getElementById('mAuth').hidden).catch(()=>{});chk('Neues Passwort gespeichert',users['anna@x.de'].pw==='neuesPW99!x');
 chk('Kein eingeschleuster Code',!(await A.evaluate(()=>window.PWN)));
 chk('Keine Skriptfehler',!A.errs.length&&!B.errs.length,[A.errs,B.errs]);
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
