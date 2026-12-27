/* Radpack-Test: kartenhoehe (8.77) – Etappenkarten gleich aufgebaut: Ortszeit-Hinweis nur, wenn die Uhrzeit wirklich abweicht
   (Wien/Rom vom deutschen Gerät: keiner); hat eine Etappe ihn, bekommen die übrigen eine leere Zeile gleicher Höhe.
   Aufruf: node tests/kartenhoehe.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m)};
const R=(id,to,c,la,lo)=>({id,type:'ride',from:'X',to,country:c,km:80,min:300,up:500,dn:500,sLat:la,sLng:lo,eLat:la,eLng:lo,acc:{status:'gebucht',name:'Hotel',pp:50}});
const mk=(id,days)=>({id,name:id,start:'2027-05-06',persons:4,rooms:2,days:[{id:id+'a',type:'travel',from:'Köln',to:'München',acc:{status:'entfällt'}},...days]});
const alpen=mk('alpen',[R('a1','Fall','Deutschland',47.57,11.53),R('a2','Innsbruck','Österreich',47.28,11.39),R('a3','Mals','Italien',46.69,10.55)]);
const west=mk('west',[R('w1','Bordeaux','Frankreich',44.84,-0.58),R('w2','Lissabon','Portugal',38.72,-9.14)]);
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8843,async()=>{
 const b=await chromium.launch();const errs=[];
 const run=async(tz,t)=>{const pg=await(await b.newContext({viewport:{width:390,height:844},timezoneId:tz})).newPage();pg.on('pageerror',e=>errs.push(e.message));
  await pg.route(/supabase|nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(t=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},t);
  await pg.goto('http://localhost:8843/');await pg.waitForFunction(n=>document.querySelectorAll('#rail .day.ride .sunl').length===n,t.days.length-1);
  return pg.evaluate(()=>[...document.querySelectorAll('#rail .day.ride')].map(c=>{const T=c.getBoundingClientRect().top,z=c.querySelector('.sunz');
   return {to:c.querySelector('.dest').textContent,z:z?z.textContent.trim():null,zh:z?z.getBoundingClientRect().height:0,hid:z?z.getAttribute('aria-hidden'):null,
    st:Math.round(c.querySelector('.stats').getBoundingClientRect().top-T),up:Math.round(c.querySelector('.minil').getBoundingClientRect().top-T)}}))};
 let r=await run('Europe/Berlin',alpen);
 ok(r.every(x=>x.z===null),'Gerät in Deutschland: kein Ortszeit-Hinweis für Deutschland, Österreich, Italien '+JSON.stringify(r.map(x=>x.z)));
 ok(r.every(x=>x.st===r[0].st&&x.up===r[0].up),'Gerät in Deutschland: alle Etappenkarten gleich hoch aufgebaut '+JSON.stringify(r.map(x=>[x.st,x.up])));
 r=await run('Europe/Lisbon',alpen);
 ok(r.every(x=>x.z&&/^Ortszeit /.test(x.z)),'Gerät in Portugal: Hinweis bei allen (Uhrzeit weicht ab) '+JSON.stringify(r.map(x=>x.z)));
 r=await run('Europe/Berlin',west);
 const bo=r.find(x=>x.to==='Bordeaux'),li=r.find(x=>x.to==='Lissabon');
 ok(li.z==='Ortszeit Lisbon'&&bo.z==='','Lissabon mit Hinweis, Bordeaux (gleiche Uhrzeit) mit leerer Zeile '+JSON.stringify([bo.z,li.z]));
 ok(bo.zh===li.zh&&bo.zh>0&&bo.hid==='true','leere Zeile gleich hoch und für VoiceOver ausgeblendet '+JSON.stringify([bo.zh,li.zh,bo.hid]));
 ok(bo.st===li.st&&bo.up===li.up,'beide Karten gleich hoch aufgebaut '+JSON.stringify([[bo.st,bo.up],[li.st,li.up]]));
 ok(!errs.length,'keine Skriptfehler '+errs.join(' | '));
 console.log(`${pass} bestanden, ${fail} fehlgeschlagen`);await b.close();srv.close();process.exit(fail?1:0)});
