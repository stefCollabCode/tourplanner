/* Radpack-Test: stempel – Stempel auf den Etappenkarten (8.18). Aufruf: node tests/stempel.test.js (Playwright + Chromium nötig)
   Wasserzeichen vor der Ankunft, gestempelt sobald jemand aus der Gruppe einträgt, automatische Szenen, Szene/Uhrzeit von Hand, Abgleich */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const U={a:{id:'u1',email:'anna@x.de'},b:{id:'u2',email:'ben@x.de'}};
const iso=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE')};
/* Etappe 1 gestern, Etappe 2 heute (Zeltnacht), Etappe 3 morgen (letzte) */
const ride=(id,km,min,up,acc)=>({id,type:'ride',from:'A',to:'B',km,min,up,dn:up,acc});
let trips={t1:{id:'t1',owner:'u1',version:1,data:{id:'t1',name:'Alpen',start:iso(-1),days:[ride('r1',60,240,500,{status:'gebucht'}),ride('r2',50,200,300,{status:'spontan',kind:'camp'}),ride('r3',70,260,400,{status:'offen'})],todos:[]}}};
const members=[{trip_id:'t1',email:'ben@x.de',created_at:'2026-01-01T00:00:00Z',invited_by:'u1'}];
const isMem=(u,id)=>trips[id]&&(trips[id].owner===u.id||members.some(m=>m.trip_id===id&&m.email===u.email));
const f=(q,r)=>q.filters.every(([k,v])=>r[k]===v);
const db=s=>{const q=JSON.parse(s),u=q.user,out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'){if(q.op==='select')return out(Object.values(trips).filter(t=>isMem(u,t.id)).map(t=>JSON.parse(JSON.stringify(t))));
  if(q.op==='insert'){const p=q.payload;trips[p.id]={id:p.id,data:JSON.parse(JSON.stringify(p.data)),version:1,owner:u.id};const r={version:1,owner:u.id};return out(q.single?r:[r])}
  if(q.op==='update'){const r=Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t));r.forEach(t=>{t.data=JSON.parse(JSON.stringify(q.payload.data));t.version++});return out(r.map(t=>({version:t.version})))}}
 if(q.table==='trip_members'&&q.op==='select')return out(members.filter(m=>isMem(u,m.trip_id)&&f(q,m)));
 if(q.table==='profiles'&&q.op==='select')return out([]);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8793,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};const errs=[];
 const dev=async who=>{const ctx=await b.newContext({viewport:{width:390,height:844}});const pg=await ctx.newPage();pg.on('dialog',d=>d.accept());pg.on('pageerror',e=>errs.push(e.message));
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>'{}');await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(u=>{if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.clear();localStorage.setItem('fake-sb-session',JSON.stringify({user:u}))}},U[who]);return pg};
 const sync=pg=>pg.evaluate(async()=>{cloudNow();await sleep(50);await CQ;await CQ});
 const off=pg=>pg.evaluate(()=>{clearTimeout(PUSHT);window.__cs=cloudSoon;cloudSoon=()=>{}});
 const on=async pg=>{await pg.evaluate(()=>{cloudSoon=window.__cs});await sync(pg)};
 const st=(pg,k)=>pg.$eval(`#rail .day[data-k="${k}"] .stamp`,s=>({cls:s.getAttribute('class'),st:s.dataset.st,txt:s.textContent,color:getComputedStyle(s).color,op:+getComputedStyle(s).opacity}));
 const done=(k,key)=>{const d=trips.t1.data.days.find(x=>x.id===k);return d&&d.done&&d.done[key]};
 const hand=async(pg,i,km,mt)=>{await pg.evaluate(i=>gdOpen(i),i);await pg.waitForSelector('#mDone:not([hidden]) .stpick');
  await pg.click('#mDone [data-act="gd-hand"]');await pg.fill('#gdKm',km);await pg.fill('#gdMin',mt);await pg.click('#mDone [data-act="gd-save"]');await pg.waitForSelector('#mDone',{state:'hidden'})};
 const A=await dev('a'),B=await dev('b');await Promise.all([A.goto('http://localhost:8793/'),B.goto('http://localhost:8793/')]);
 await Promise.all([A,B].map(pg=>pg.waitForFunction(()=>USER&&S.trips.some(t=>t.id==='t1')&&document.querySelector('#rail .day[data-k="2"]'))));await sync(A);await sync(B);

 // 1. Vor der Ankunft: überall Wasserzeichen
 for(const k of [0,1,2]){const s=await st(A,k);chk(`Etappe ${k+1} ohne Eintrag: Wasserzeichen (Grundstempel, blass)`,/\bwm\b/.test(s.cls)&&s.st==='base'&&s.op<.2,s)}
 chk('Wasserzeichen ohne Uhrzeit',!/\d:\d\d/.test((await st(A,0)).txt));
 chk('Stempel fängt keine Klicks ab',await A.$eval('#rail .stamp',s=>getComputedStyle(s).pointerEvents==='none'));

 // 2. Ben trägt Etappe 1 ein (gestern, deutlich langsamer als geplant) → bei Anna gestempelt: Kuchen
 await B.evaluate(()=>gdOpen(0));await B.waitForSelector('#mDone:not([hidden]) .stpick');
 chk('Blatt: Uhrzeit nicht vorbelegt, wenn die Etappe nicht heute ist',await B.$eval('#gdAt',e=>e.value===''));
 chk('Blatt: „Automatisch“ vorausgewählt, 14 Möglichkeiten',await B.evaluate(()=>document.querySelector('.stpick [aria-checked="true"]').dataset.v==='auto'&&document.querySelectorAll('.stpick button').length===14));
 chk('Blatt: Fokus nicht im Uhrzeitfeld',await B.evaluate(()=>new Promise(r=>setTimeout(()=>r(document.activeElement.id!=='gdAt'),80))));
 await B.evaluate(()=>closeM('mDone'));
 await hand(B,0,'61','5:10');const sb=await st(B,0);
 chk('Ben: Etappe 1 gestempelt (Kuchen, in Farbe)',/\bink\b/.test(sb.cls)&&sb.st==='kuchen'&&sb.op>.5,sb);
 await sync(B);chk('In der Cloud: Eintrag von Ben ohne Uhrzeit/Szene',!!done('r1','ben@x.de')&&!('at' in done('r1','ben@x.de'))&&!('st' in done('r1','ben@x.de')),done('r1','ben@x.de'));
 await sync(A);await A.waitForFunction(()=>document.querySelector('#rail .day[data-k="0"] .stamp.ink'));const sa=await st(A,0);
 chk('Anna: Etappe 1 gestempelt, obwohl sie selbst nichts eingetragen hat',sa.st==='kuchen'&&/\bink\b/.test(sa.cls),sa);
 chk('Anna: Szenenfarbe (Kuchen = rot-orange)',sa.color==='rgb(184, 64, 28)',sa.color);

 // 3. Automatische Regeln
 const auto=await A.evaluate(()=>{const t=cur(),d=t.days,r=(i,g)=>stampAuto(t,d[i],i,g);return {
  ziege:r(0,{km:60,min:240,up:1600}),lang:r(0,{km:104,min:200,up:100}),zeit:r(0,{km:40,min:370,up:100}),kuchen:r(0,{km:60,min:300,up:500}),knapp:r(0,{km:60,min:280,up:500}),
  zelt:r(1,{km:50,min:200,up:300}),bier:r(2,{km:70,min:900,up:3000}),base:r(0,{km:60,min:240,up:500}),ohneZeit:r(0,{km:60,min:null,up:null})}});
 chk('Auto: ab 1.500 hm → Bergziege',auto.ziege==='ziege',auto);chk('Auto: ab 100 km → Irgendwie',auto.lang==='zielfoto');chk('Auto: ab 6 h → Irgendwie',auto.zeit==='zielfoto');
 chk('Auto: mehr als 20 % langsamer → Kuchen; knapp darunter nicht',auto.kuchen==='kuchen'&&auto.knapp==='base');chk('Auto: Zeltnacht → Zelt',auto.zelt==='zelt');
 chk('Auto: letzte Etappe → Zielbier (vor allen anderen Regeln)',auto.bier==='zielbier');chk('Auto: sonst Grundstempel',auto.base==='base'&&auto.ohneZeit==='base');

 // 4. Heute: Uhrzeit vorbelegt, Szene vorher gewählt, dann eingetragen
 await A.evaluate(()=>gdOpen(1));await A.waitForSelector('#mDone:not([hidden]) .stpick');
 const pre=await A.$eval('#gdAt',e=>e.value);const now=new Date();const diff=Math.abs((+pre.slice(0,2)*60+ +pre.slice(3))-(now.getHours()*60+now.getMinutes()));
 chk('Heute: Uhrzeit mit der aktuellen Zeit vorbelegt',/^\d\d:\d\d$/.test(pre)&&(diff<3||diff>1430),pre);
 chk('Auto-Vorschau zeigt die Zeltnacht',await A.$eval('.stpick [data-v="auto"] .stamp',s=>s.dataset.st==='zelt'));
 await A.click('#mDone [data-act="gd-hand"]');await A.fill('#gdKm','52');await A.fill('#gdMin','3:30');
 await A.click('.stpick [data-v="hund"]');chk('Szene ohne Eintrag: gewählt, noch nichts gespeichert',await A.evaluate(()=>GD.st==='hund'&&!cur().days[1].done&&document.querySelector('.stpick [aria-checked="true"]').dataset.v==='hund'));
 await A.fill('#gdAt','17:05');await A.$eval('#gdAt',e=>e.dispatchEvent(new Event('change',{bubbles:true})));
 chk('Szene/Uhrzeit wählen lässt eingetippte Werte stehen',await A.evaluate(()=>$('#gdKm').value==='52'&&$('#gdMin').value==='3:30'));
 await A.click('#mDone [data-act="gd-save"]');await A.waitForSelector('#mDone',{state:'hidden'});
 const e2=await A.evaluate(()=>cur().days[1].done[meKey()]);chk('Eintrag übernimmt Szene und Uhrzeit',e2&&e2.st==='hund'&&e2.at==='17:05',e2);
 const s2=await st(A,1);chk('Karte: Hund-Stempel mit Uhrzeit',s2.st==='hund'&&/17:05/.test(s2.txt)&&/\bink\b/.test(s2.cls),s2);

 // 5. Vorhandener Eintrag: Änderungen gelten sofort
 await A.evaluate(()=>gdOpen(1));await A.waitForSelector('#mDone:not([hidden]) .stpick');
 chk('Blatt zeigt gespeicherte Uhrzeit und Szene',await A.evaluate(()=>$('#gdAt').value==='17:05'&&document.querySelector('.stpick [aria-checked="true"]').dataset.v==='hund'));
 await A.fill('#gdAt','18:20');await A.$eval('#gdAt',e=>e.dispatchEvent(new Event('change',{bubbles:true})));
 await A.waitForFunction(()=>/18:20/.test(document.querySelector('#rail .day[data-k="1"] .stamp').textContent));chk('Uhrzeit geändert: sofort auf der Karte',true);
 await A.click('.stpick [data-v="auto"]');await A.waitForFunction(()=>document.querySelector('#rail .day[data-k="1"] .stamp').dataset.st==='zelt');
 chk('Zurück auf „Automatisch“: Szene entfernt, Zelt-Stempel',await A.evaluate(()=>!('st' in cur().days[1].done[meKey()])));
 chk('Blatt bleibt offen, keine Rückfrage nötig',await A.evaluate(()=>!$('#mDone').hidden&&!GD.dirty));
 await A.evaluate(()=>gdCancel());await A.waitForSelector('#mDone',{state:'hidden'});
 chk('Etappe 3 (morgen) bleibt Wasserzeichen',/\bwm\b/.test((await st(A,2)).cls));

 // 6. Bereinigung
 const fx=await A.evaluate(()=>fixDone({'a@x.de':{km:5,at:'25:99',st:'xyz'},'b@x.de':{km:5,at:'7:05',st:'eis'},'c@x.de':{km:5,at:{},st:['hund']}}));
 chk('fixDone: ungültige Uhrzeit/Szene verworfen, gültige behalten (7:05 → 07:05)',!fx['a@x.de'].at&&!fx['a@x.de'].st&&fx['b@x.de'].at==='07:05'&&fx['b@x.de'].st==='eis'&&!fx['c@x.de'].at&&!fx['c@x.de'].st,fx);

 // 7. Gleichzeitig: Anna ändert ihre Szene (Etappe 2), Ben seine (Etappe 1) – beide bleiben
 await sync(A);await sync(B);await off(B);
 await B.evaluate(()=>{const d=cur().days[0];d.done[meKey()].st='platten';d.done[meKey()].at='15:30';saveLocal()});
 await A.evaluate(()=>{const d=cur().days[1];d.done[meKey()].st='eis';saveLocal()});await sync(A);await on(B);await sync(A);
 chk('Zusammengeführt: Bens Szene und Uhrzeit',done('r1','ben@x.de')&&done('r1','ben@x.de').st==='platten'&&done('r1','ben@x.de').at==='15:30',done('r1','ben@x.de'));
 chk('Zusammengeführt: Annas Szene und Uhrzeit',done('r2','anna@x.de')&&done('r2','anna@x.de').st==='eis'&&done('r2','anna@x.de').at==='18:20',done('r2','anna@x.de'));
 await A.waitForFunction(()=>document.querySelector('#rail .day[data-k="0"] .stamp').dataset.st==='platten');chk('Anna sieht Bens Szene auf Etappe 1',true);

 // 8. Dunkelmodus: helle Szenenfarbe, kein Multiplizieren
 await A.emulateMedia({colorScheme:'dark'});const dk=await A.$eval('#rail .day[data-k="1"] .stamp',s=>({c:getComputedStyle(s).color,m:getComputedStyle(s).mixBlendMode}));
 chk('Dunkelmodus: helle Variante, aufhellend gemischt (Text bleibt lesbar)',dk.c==='rgb(242, 156, 192)'&&dk.m==='screen',dk);

 // 9. Lage: oben rechts, unterhalb der Datumszeile, Drehung je Etappe verschieden
 const pose=await A.evaluate(()=>[...document.querySelectorAll('#rail .day[data-k] .stamp')].map(s=>{const c=s.closest('.day').getBoundingClientRect(),m=s.closest('.day').querySelector('.meta').getBoundingClientRect(),r=s.getBoundingClientRect();
  return {rot:getComputedStyle(s).getPropertyValue('--rot').trim(),right:c.right-r.right,top:r.top-m.bottom,left:r.left-c.left-c.width/2}}));
 chk('Stempel oben rechts (darf das Datum überdecken)',pose.every(p=>p.left>0&&p.top>-80&&p.top<40),pose);
 chk('Drehung je Etappe verschieden',new Set(pose.map(p=>p.rot)).size===pose.length,pose.map(p=>p.rot));
 chk('Lage bleibt beim Neuzeichnen gleich',await A.evaluate(()=>{const a=[...document.querySelectorAll('#rail .stamp')].map(s=>s.style.cssText).join();render();return a===[...document.querySelectorAll('#rail .stamp')].map(s=>s.style.cssText).join()}));
 chk('Keine Fehler im Browser',!errs.length,errs);
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
