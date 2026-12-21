/* Radpack-Test: ueberblenden – Aufruf: node tests/ueberblenden.test.js (Playwright + Chromium nötig)
   8.35: Beim Wischen zwischen Packliste und Startkarte blenden Radfoto und Grat (samt Zeilen unter der großen Zahl), Überschrift und
   große Zahl mit dem Finger ineinander über, statt nach dem Stehenbleiben hart umzuschalten. Foto bleibt geladen, Kartenleiste springt nicht. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'anna@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const trip={id:'r1',name:'Radtour',start:iso(20),persons:2,days:[{id:'d0',type:'ride',from:'A',to:'B',km:50},{id:'d1',type:'ride',from:'B',to:'C',km:40}]};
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
  return {pf:+getComputedStyle($('#tour')).getPropertyValue('--pf'),ph:+g(ph).opacity,phv:g(ph).visibility==='visible',rw:+g(rw).opacity,rwv:g(rw).visibility==='visible',sd:+g(sd).opacity,pon:PON,img:!!ph.querySelector('img'),hb:+g($('#tour .rbase')).opacity,hp:+g($('#rPk')).opacity,hpv:g($('#rPk')).visibility==='visible',lb:$('#rLbl').textContent,lp:$('#rPk .lbl').textContent,kp:$('#rPk .big').textContent,rail:Math.round($('#rail').getBoundingClientRect().top+scrollY)}});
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
  chk('Startkarte aktiv: Kopf der Packliste liegt unsichtbar bereit',s.hb===1&&!s.hpv&&/Packliste/.test(s.lp)&&/kg/.test(s.kp)&&/Gesamte Tour/i.test(s.lb),s);
  const r0=s.rail;
  await at(.5);s=await st();
  chk('Halbwegs gewischt: Foto und Grat je halb sichtbar (überblendet)',Math.abs(s.pf-.5)<.06&&Math.abs(s.ph-.5)<.06&&Math.abs(s.rw-.5)<.06&&s.phv&&s.rwv,s);
  chk('Halbwegs: Zeilen unter der Zahl blenden mit Überschrift und Zahl aus',await pg.evaluate(()=>!!$('#rSide').closest('.rbase'))&&s.hb<.3,s);
  await at(.25);const a=await st();await at(.75);const c=await st();
  chk('Überblendung folgt dem Finger (mehr Packliste → mehr Foto)',a.ph<s.ph&&s.ph<c.ph&&a.rw>s.rw&&s.rw>c.rw,[a.ph,s.ph,c.ph]);
  chk('Während des Wischens schaltet die Auswahl noch nicht um',!c.pon,c);
  chk('Überschrift und Zahl blenden nacheinander über: erst Startkarte aus, dann Packliste ein',a.hb>.5&&a.hp===0&&s.hb<.3&&s.hp<.3&&c.hb===0&&c.hp>.5&&c.hpv,[[a.hb,a.hp],[s.hb,s.hp],[c.hb,c.hp]]);
  await at(1);s=await st();
  chk('Packliste ganz in der Mitte: Foto voll sichtbar, Grat weg – auch bevor die Auswahl umschaltet',s.pf===1&&s.ph===1&&s.phv&&s.rw===0,s);
  await pg.evaluate(()=>{const r=$('#rail');r.style.scrollSnapType='';LOCK=0;r.dispatchEvent(new Event('scroll'))});await pg.waitForFunction(()=>PON);s=await st();
  chk('Packliste ausgewählt: Foto voll, Grat unsichtbar (nicht antippbar)',s.ph===1&&s.phv&&!s.rwv,s);
  chk('Packliste ausgewählt: Kopf zeigt die Packliste voll, Startkarte liegt unsichtbar bereit',/Packliste/.test(s.lb)&&s.hb===1&&!s.hpv&&/Gesamte Tour/i.test(s.lp)&&/km/.test(s.kp),s);
  chk('Kartenleiste bleibt auf gleicher Höhe',s.rail===r0,[r0,s.rail]);
  await at(.5);s=await st();
  {const z=await (async()=>{await at(.25);return st()})();chk('Zurückwischen: Kopf der Startkarte blendet ein, bevor die Auswahl umschaltet',z.pon&&z.hp>.5&&z.hb===0&&z.hpv,z);await at(.5);s=await st()}
  chk('Zurückwischen: wieder halb und halb, solange Packliste noch ausgewählt ist',s.pon&&Math.abs(s.ph-.5)<.06&&Math.abs(s.rw-.5)<.06&&s.rwv&&s.phv,s);
  await at(0);await pg.evaluate(()=>{const r=$('#rail');r.style.scrollSnapType='';LOCK=0;r.dispatchEvent(new Event('scroll'))});await pg.waitForFunction(()=>!PON);s=await st();
  chk('Zurück auf der Startkarte: Grat voll, Foto unsichtbar und nicht antippbar',s.pf===0&&s.rw===1&&!s.phv&&s.img,s);
  await pg.evaluate(()=>railEnd(false));await pg.evaluate(()=>setSel(0));s=await st();
  chk('Etappe aktiv: kein Foto',s.pf===0&&!s.phv,s);
  await pg.evaluate(()=>{const r=$('#rail');r.scrollLeft=0;LOCK=0});await pg.waitForFunction(()=>PON);await pg.waitForFunction(()=>+getComputedStyle($('#tour')).getPropertyValue('--pf')===1);
  await pg.evaluate(()=>railEnd(false));await pg.waitForFunction(()=>!PON&&+getComputedStyle($('#tour')).getPropertyValue('--pf')===0);s=await st();
  chk('« zur Startkarte: Foto blendet mit der Leiste aus',!s.phv&&s.rw===1,s);
  chk('Keine Skriptfehler',!errs.length,errs);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
