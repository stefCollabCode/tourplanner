/* Radpack-Test: pruefung – Korrekturen aus der Gesamtprüfung (8.14). Aufruf: node tests/pruefung.test.js (Playwright + Chromium nötig) */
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
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8791,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const dev=async()=>{const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const pg=await ctx.newPage();pg.errs=[];pg.on('pageerror',e=>pg.errs.push(e.message));pg.on('dialog',d=>{pg.lastDialog=d.message();pg.dlgAccept?d.accept():d.dismiss()});
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',auth);await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));
  await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());await pg.goto('http://localhost:8791/');return pg};
 /* nach dem Umschalten setzt die App den Cursor nach 30 ms ins erste Feld – erst danach tippen */
 const login=async(pg,e)=>{await pg.waitForSelector('#lpage #aEmail');await pg.click('#lpage [data-mode=signup]');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='aEmail');
  await pg.fill('#aEmail',e);await pg.fill('#aPw','Geheim123!');await pg.fill('#aPw2','Geheim123!');await pg.click('#aBody .btn.primary');await pg.waitForSelector('[data-act=a-resend]');
  confirmMail(e);await pg.click('#aBody .btn.primary');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='aPw');await pg.fill('#aEmail',e);await pg.fill('#aPw','Geheim123!');await pg.click('#aBody .btn.primary');await pg.waitForFunction(()=>USER&&CST==='ok')};
 const pg=await dev();await login(pg,'a@x.de');

 // 1. Assistent ohne Komoot: Etappen von Hand, Ruhetag und Rückreise bleiben
 await pg.evaluate(()=>wizOpen('new'));await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='wKomoot');await pg.fill('#wName','Handgeplant');await pg.fill('#wArrD','2027-08-01');await pg.fill('#wStart','2027-08-02');await pg.fill('#wRest','2027-08-04');await pg.fill('#wEnd','2027-08-07');
 await pg.click('#wNext');await pg.waitForSelector('#wBody [data-row]');await pg.fill('#wBody [data-row="0"] [data-k=from]','Bahnhof');
 for(let i=0;i<3;i++)await pg.click('#wBody [data-act=w-add][data-type=ride]');
 await pg.click('#wNext');await pg.click('#wSave');await pg.waitForFunction(()=>cur()&&cur().name==='Handgeplant');
 const days=await pg.evaluate(()=>{const t=cur();return t.days.map((d,i)=>dayDate(t,i)+' '+dayName(t,i))});
 chk('Assistent von Hand: Anreise, Ruhetag am 4.8., Rückreise am 7.8.',days[0]==='2027-08-01 Anreise'&&days.includes('2027-08-04 Ruhetag')&&days[days.length-1]==='2027-08-07 Rückreise'&&days.filter(x=>/Etappe/.test(x)).length===3,days);
 chk('Assistent: Eingabe am Anreisetag aus Schritt 2 bleibt',await pg.evaluate(()=>cur().days[0].from)==='Bahnhof');
 // Speichern direkt aus Schritt 2 bildet den Rahmen ebenso
 await pg.evaluate(()=>wizOpen('new'));await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='wKomoot');await pg.fill('#wName','Direkt');await pg.fill('#wStart','2027-09-01');await pg.fill('#wEnd','2027-09-04');await pg.click('#wNext');
 for(let i=0;i<2;i++)await pg.click('#wBody [data-act=w-add][data-type=ride]');await pg.click('#wSave');await pg.waitForFunction(()=>cur()&&cur().name==='Direkt');
 chk('Speichern in Schritt 2: Rückreise angelegt',await pg.evaluate(()=>{const t=cur();return dayName(t,t.days.length-1)==='Rückreise'&&dayDate(t,t.days.length-1)==='2027-09-04'}));
 chk('Schritt 3 ohne „Offene Punkte“',await pg.evaluate(()=>{wizOpen('edit');W.step=3;wizRender();const x=document.getElementById('wBody').textContent;closeM('mWiz');W=null;return !/Offene Punkte/.test(x)}));

 // 3. Sicherung einspielen „als Kopie“: Kopie geht in die Cloud
 const trip={id:'imp1',name:'Imp',start:'2027-07-09',days:[{type:'ride',from:'A',to:'B',km:50},{type:'ride',from:'B',to:'C',km:40}]};
 const f=path.join(os.tmpdir(),'pruefung-imp1.json');fs.writeFileSync(f,JSON.stringify(trip));
 await pg.setInputFiles('#fileImp',f);await pg.waitForFunction(()=>S.sync.imp1&&S.sync.imp1.remote);
 pg.dlgAccept=false;await pg.setInputFiles('#fileImp',f);await pg.waitForFunction(()=>S.trips.some(t=>t.name==='Imp (Import)'));
 await pg.waitForFunction(()=>{const c=S.trips.find(t=>t.name==='Imp (Import)');return S.sync[c.id]&&S.sync[c.id].remote},null,{timeout:10000}).catch(()=>{});
 const cid=await pg.evaluate(()=>S.trips.find(t=>t.name==='Imp (Import)').id);
 chk('Import als Kopie: Kopie liegt in der Cloud',!!trips[cid]&&trips[cid].data.name==='Imp (Import)',Object.keys(trips));
 chk('Import als Kopie: Original unverändert in der Cloud',trips.imp1&&trips.imp1.data.name==='Imp');

 // 4. Tag-Fenster: ↑ am ersten Tag gesperrt, „Verwerfen“ verwirft
 await pg.evaluate(()=>{S.active='imp1';SEL=null;render()});await pg.evaluate(()=>dayOpen(0));await pg.waitForSelector('#mDay:not([hidden]) #dTo');
 chk('Erster Tag: ↑ gesperrt, ↓ möglich',await pg.$eval('#mDay [data-act=d-up]',x=>x.disabled)&&!(await pg.$eval('#mDay [data-act=d-down]',x=>x.disabled)));
 await pg.fill('#dTo','GEÄNDERT');await pg.evaluate(()=>act('d-up',document.querySelector('#mDay [data-act=d-up]')));
 await pg.evaluate(()=>{dayCancel()});await pg.waitForSelector('#mAsk');await pg.click('#mAsk [data-v=drop]');await pg.waitForFunction(()=>document.getElementById('mDay').hidden);
 chk('Verwerfen nach ↑ am ersten Tag: Änderung weg',await pg.evaluate(()=>cur().days[0].to)==='B');
 await pg.evaluate(()=>dayOpen(cur().days.length-1));await pg.waitForSelector('#mDay:not([hidden])');
 chk('Letzter Tag: ↓ gesperrt, ↑ möglich',await pg.$eval('#mDay [data-act=d-down]',x=>x.disabled)&&!(await pg.$eval('#mDay [data-act=d-up]',x=>x.disabled)));
 await pg.evaluate(()=>{closeM('mDay');D=null});

 // 2. Einladungstext passt zur Anmeldeseite
 const txt=await pg.evaluate(()=>{let x='';const s=navigator.clipboard;navigator.clipboard.writeText=v=>{x=v;return Promise.resolve()};memShare('b@x.de');return x});
 chk('Einladungstext nennt „Eingeladen? Konto anlegen“',/„Eingeladen\? Konto anlegen“/.test(txt)&&!/unten auf „Konto“/.test(txt),txt);
 chk('Fehlermeldungen zum Mailversand ohne „nicht eingerichtet“',await pg.evaluate(()=>!/nicht eingerichtet/.test(aErr({code:'email_address_not_authorized'}))&&/Mail konnte gerade nicht/.test(aErr({message:'Error sending confirmation email'}))));

 chk('Keine Skriptfehler',!pg.errs.length,pg.errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
