/* Radpack-Test: ueberblenden – Aufruf: node tests/ueberblenden.test.js (Playwright + Chromium nötig)
   8.35: Beim Wischen zwischen Packliste und Startkarte blenden Radfoto und Grat (samt Zeilen unter der großen Zahl), Überschrift und
   große Zahl mit dem Finger ineinander über, statt nach dem Stehenbleiben hart umzuschalten.
   8.43: Karten neben der Mitte bleiben gleich groß (kein Hervorheben beim Einrasten).
   8.37: Überschrift und große Zahl blenden genauso zwischen allen Karten (Etappe ↔ Etappe, Start ↔ Etappe, Ziel). Foto bleibt geladen, Kartenleiste springt nicht. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'anna@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const trip={id:'r1',name:'Radtour',start:iso(20),persons:2,days:[{id:'d0',type:'ride',from:'A',to:'B',km:50},{id:'d1',type:'ride',from:'B',to:'C',km:40},{id:'d2',type:'ride',from:'C',to:'D',km:65}]};
let img='';
const handler=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:'r1',data:trip,version:1,owner:'u1'}]);
 if(q.table==='trip_members')return out([]);
 if(q.table==='profiles'&&q.op==='select')return out([{id:'u1',email:me.email,fig:null,nick:'Speiche',pack:null}]);
 return out(null)};
const stor=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.op==='download'&&img)return out({d:img,ct:'image/jpeg'});return out(null,{message:'Object not found',statusCode:'404'})};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8798,async()=>{
 const b=await chromium.launch();const errs=[];
 {const p=await b.newPage();img=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=1200;c.height=675;const x=c.getContext('2d');x.fillStyle='#3a6';x.fillRect(0,0,1200,675);return c.toDataURL('image/jpeg',.8).split(',')[1]});await p.close()}
 const pg=await (await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__stor',stor);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
 await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.addInitScript(([l,t])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}));localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},[me,trip]);
 /* Zustand oben: Anteil Packliste, Deckkraft von Foto, Grat und Zeile unter der Zahl, sichtbar ja/nein */
 const st=()=>pg.evaluate(()=>{const g=e=>getComputedStyle(e);const ph=$('#radph'),rw=$('#rwrap'),sd=$('#rSide');
  return {pf:+getComputedStyle($('#tour')).getPropertyValue('--pf'),ph:+g(ph).opacity,phv:g(ph).visibility==='visible',rw:+g(rw).opacity,rwv:g(rw).visibility==='visible',sd:+g(sd).opacity,pon:PON,img:!!ph.querySelector('img'),hb:+g($('#tour .rbase')).opacity,hp:+g($('#rPk')).opacity,hpv:g($('#rPk')).visibility==='visible',lb:$('#rLbl').textContent,lp:($('#rPk .lbl')||{}).textContent,kp:($('#rPk .big')||{}).textContent/* 8.53: #rPk bleibt leer, bis zum ersten Mal zu einer Nachbarkarte gewischt wird */,rail:Math.round($('#rail').getBoundingClientRect().top+scrollY)}});
 /* Leiste an eine Stelle zwischen Packliste (1) und Startkarte (0) stellen, ohne Einrasten */
 const at=fr=>pg.evaluate(async fr=>{const r=$('#rail');r.style.scrollSnapType='none';LOCK=Date.now()+5000;r.scrollLeft=railS(r)*(1-fr);await new Promise(q=>requestAnimationFrame(()=>requestAnimationFrame(q)))},fr);
 try{
  await pg.goto('http://localhost:8798/');
  await pg.waitForFunction(()=>document.querySelector('#rail .day.pack')&&document.querySelector('#rail .day.start')&&document.querySelector('#radph img')&&Date.now()>LOCK);
  /* nach dem Start einen Moment ruhig: Auswahl und Leiste stehen auf der Startkarte */
  await pg.waitForFunction(()=>{const q=!PON&&!!$('#rail .day.start.on')&&Date.now()>LOCK;window.__ok=q?(window.__ok||0)+1:0;return window.__ok>5},null,{polling:100});
  let s=await st();
  chk('Startkarte aktiv: Grat und Zeilen voll da, Foto unsichtbar',s.pf===0&&s.rw===1&&s.rwv&&s.sd===1&&!s.phv,s);
  chk('Foto ist schon geladen, bevor zur Packliste gewischt wird (kein Aufblitzen)',s.img,s);
  chk('Startkarte aktiv: nur der eigene Kopf sichtbar',s.hb===1&&!s.hpv&&/Gesamte Tour/i.test(s.lb),s);
  const r0=s.rail;
  await at(.5);s=await st();
  chk('Halbwegs gewischt: Foto und Grat je halb sichtbar (überblendet)',Math.abs(s.pf-.5)<.06&&Math.abs(s.ph-.5)<.06&&Math.abs(s.rw-.5)<.06&&s.phv&&s.rwv,s);
  chk('Halbwegs: Zeilen unter der Zahl blenden mit Überschrift und Zahl aus',await pg.evaluate(()=>!!$('#rSide').closest('.rbase'))&&s.hb<.3,s);
  await at(.25);const a=await st();await at(.75);const c=await st();
  chk('Überblendung folgt dem Finger (mehr Packliste → mehr Foto)',a.ph<s.ph&&s.ph<c.ph&&a.rw>s.rw&&s.rw>c.rw,[a.ph,s.ph,c.ph]);
  chk('Während des Wischens schaltet die Auswahl noch nicht um',!c.pon,c);
  chk('Überschrift und Zahl blenden nacheinander über: erst Startkarte aus, dann Packliste ein',a.hb>.5&&a.hp===0&&s.hb<.3&&s.hp<.3&&c.hb===0&&c.hp>.5&&c.hpv&&/Packliste/.test(c.lp)&&/kg/.test(c.kp),[[a.hb,a.hp],[s.hb,s.hp],[c.hb,c.hp]]);
  await at(1);s=await st();
  chk('Packliste ganz in der Mitte: Foto voll sichtbar, Grat weg – auch bevor die Auswahl umschaltet',s.pf===1&&s.ph===1&&s.phv&&s.rw===0,s);
  await pg.evaluate(()=>{const r=$('#rail');r.style.scrollSnapType='';LOCK=0;r.dispatchEvent(new Event('scroll'))});await pg.waitForFunction(()=>PON);s=await st();
  chk('Packliste ausgewählt: Foto voll, Grat unsichtbar (nicht antippbar)',s.ph===1&&s.phv&&!s.rwv,s);
  chk('Packliste ausgewählt: Kopf zeigt die Packliste voll, kein zweiter Kopf sichtbar',/Packliste/.test(s.lb)&&s.hb===1&&!s.hpv,s);
  chk('Kartenleiste bleibt auf gleicher Höhe',s.rail===r0,[r0,s.rail]);
  await at(.5);s=await st();
  {const z=await (async()=>{await at(.25);return st()})();chk('Zurückwischen: Kopf der Startkarte blendet ein, bevor die Auswahl umschaltet',z.pon&&z.hp>.5&&z.hb===0&&z.hpv&&/Gesamte Tour/i.test(z.lp)&&/km/.test(z.kp),z);await at(.5);s=await st()}
  chk('Zurückwischen: wieder halb und halb, solange Packliste noch ausgewählt ist',s.pon&&Math.abs(s.ph-.5)<.06&&Math.abs(s.rw-.5)<.06&&s.rwv&&s.phv,s);
  await at(0);await pg.evaluate(()=>{const r=$('#rail');r.style.scrollSnapType='';LOCK=0;r.dispatchEvent(new Event('scroll'))});await pg.waitForFunction(()=>!PON);s=await st();
  chk('Zurück auf der Startkarte: Grat voll, Foto unsichtbar und nicht antippbar',s.pf===0&&s.rw===1&&!s.phv&&s.img,s);
  await pg.evaluate(()=>railEnd(false));await pg.evaluate(()=>setSel(0));s=await st();
  chk('Etappe aktiv: kein Foto',s.pf===0&&!s.phv,s);
  await pg.evaluate(()=>{const r=$('#rail');r.scrollLeft=0;LOCK=0});await pg.waitForFunction(()=>PON);await pg.waitForFunction(()=>+getComputedStyle($('#tour')).getPropertyValue('--pf')===1);
  await pg.evaluate(()=>railEnd(false));await pg.waitForFunction(()=>!PON&&+getComputedStyle($('#tour')).getPropertyValue('--pf')===0);s=await st();
  chk('« zur Startkarte: Foto blendet mit der Leiste aus',!s.phv&&s.rw===1,s);
  /* 8.37: zwischen zwei beliebigen Karten (Mitte von Karte a nach Karte b, Anteil fr) */
  const tw=(a,b2,fr)=>pg.evaluate(async([a,b2,fr])=>{const r=$('#rail');r.style.scrollSnapType='none';LOCK=Date.now()+5000;const sp=x=>Math.min(r.scrollWidth-r.clientWidth,Math.max(0,x.offsetLeft-(r.clientWidth-x.offsetWidth)/2)),A=r.querySelector(a),B=r.querySelector(b2);r.scrollLeft=sp(A)+(sp(B)-sp(A))*fr;await new Promise(q=>requestAnimationFrame(()=>requestAnimationFrame(q)))},[a,b2,fr]);
  const settle=k=>pg.evaluate(()=>{const r=$('#rail');r.style.scrollSnapType='';LOCK=0;r.dispatchEvent(new Event('scroll'))}).then(()=>pg.waitForFunction(k=>SEL===k&&+getComputedStyle($('#tour .rhead')).getPropertyValue('--hg')===0,k));
  const E1='.day[data-k="0"]',E2='.day[data-k="1"]';
  await pg.evaluate(()=>{const r=$('#rail'),c=r.querySelector('.day[data-k="0"]');r.scrollLeft=c.offsetLeft-(r.clientWidth-c.offsetWidth)/2;LOCK=0});await settle(0);
  s=await st();chk('Etappe 1 gewählt: Kopf zeigt Etappe 1 voll, kein zweiter Kopf',/Etappe 1/.test(s.lb)&&s.hb===1&&!s.hpv,s);
  await tw(E1,E2,.25);const e1=await st();await tw(E1,E2,.5);const e2=await st();await tw(E1,E2,.75);const e3=await st();
  chk('Etappe 1 → 2: Kopf von Etappe 2 liegt darüber (Überschrift, 40,0 km)',/Etappe 2/.test(e3.lp)&&/40,0/.test(e3.kp),e3);
  chk('Etappe 1 → 2: erst Etappe 1 aus, dann Etappe 2 ein (folgt dem Finger)',e1.hb>.5&&e1.hp===0&&e2.hb<.3&&e2.hp<.3&&e3.hb===0&&e3.hp>.5&&e3.hpv,[[e1.hb,e1.hp],[e2.hb,e2.hp],[e3.hb,e3.hp]]);
  chk('Etappe 1 → 2: Auswahl schaltet erst beim Einrasten um',/Etappe 1/.test(e3.lb),e3.lb);
  await tw(E1,E2,1);await settle(1);s=await st();chk('Eingerastet auf Etappe 2: Kopf voll, nichts doppelt',/Etappe 2/.test(s.lb)&&s.hb===1&&!s.hpv,s);
  await tw(E2,E1,.75);s=await st();chk('Zurück zu Etappe 1: Kopf von Etappe 1 blendet ein',/Etappe 1/.test(s.lp)&&s.hp>.5&&s.hb===0,s);
  await tw(E2,E1,1);await settle(0);
  await tw(E1,'.day.start',.75);s=await st();chk('Etappe 1 → Startkarte: Kopf „Gesamte Tour“ blendet ein',/Gesamte Tour/i.test(s.lp)&&s.hp>.5,s);
  await tw(E1,'.day.start',0);await settle(0);
  await pg.evaluate(()=>{const r=$('#rail'),c=r.querySelector('.day[data-k="2"]');r.scrollLeft=c.offsetLeft-(r.clientWidth-c.offsetWidth)/2;LOCK=0});await settle(2);
  {const r=await pg.evaluate(async()=>{railEnd(false);const o=[];for(let i=0;i<8;i++){await new Promise(q=>requestAnimationFrame(q));o.push([$('#rLbl').textContent,+getComputedStyle($('#tour .rhead')).getPropertyValue('--hg')])}return o});
   chk('« von Etappe 3 zur Startkarte: Kopf zeigt gleich „Gesamte Tour“, keine Überblendung beim Überspringen',r.every(x=>/Gesamte Tour/i.test(x[0]))&&r.slice(0,3).every(x=>x[1]===0),r)}
  chk('Keine Karte wird verkleinert oder hervorgehoben (8.43)',await pg.evaluate(()=>[...document.querySelectorAll('#rail .day')].every(c=>getComputedStyle(c).transform==='none')));
  chk('Keine Skriptfehler',!errs.length,errs);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
