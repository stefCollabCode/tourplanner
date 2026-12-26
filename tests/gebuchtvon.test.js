/* Radpack-Test: gebuchtvon (8.76) – „Gebucht von“ steht nicht auf der Etappenkarte, nur im Blatt der Nacht; Optionen-Zahl bleibt.
   Aufruf: node tests/gebuchtvon.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),seed=require('./lib/seed.js');let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m)};
const t=JSON.parse(JSON.stringify(seed.trips[0]));
Object.assign(t.days[0].acc,{by:'Benedikt'});Object.assign(t.days[1].acc,{by:'Carla'});Object.assign(t.days[2].acc,{status:'gebucht',name:'Gasthof Ohne',pp:50,by:''});t.days[1].cands=[{id:'c1',name:'Alternative'},{id:'c2',name:'Zweite'}];
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8842,async()=>{
 const b=await chromium.launch();const errs=[];
 const pg=await(await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.route(/supabase|nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.addInitScript(t=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},t);
 await pg.goto('http://localhost:8842/');await pg.waitForFunction(()=>document.querySelector('#rail .day .stay'));
 const card=i=>pg.evaluate(i=>{const s=document.querySelector(`#rail .day[data-i="${i}"] .stay`);return s?{txt:s.textContent,n:s.querySelectorAll('.sub').length}:null},i);
 let c=await card(0);ok(c&&!c.txt.includes('Benedikt'),'Etappenkarte 1: kein Name, wer gebucht hat');
 ok(c&&c.n===1&&c.txt.includes('p. P.'),'Etappenkarte 1: Preiszeile bleibt, keine leere Zeile');
 c=await card(1);ok(c&&!c.txt.includes('Carla')&&c.txt.includes('2 Option(en)'),'Etappenkarte 2: kein Name, Zahl der Optionen bleibt');
 const h=await pg.evaluate(()=>[0,1,2].map(i=>document.querySelector(`#rail .day[data-i="${i}"] .upb`).getBoundingClientRect().top-document.querySelector(`#rail .day[data-i="${i}"]`).getBoundingClientRect().top));
 ok(h[0]===h[2],'Knopf „Gefahrene Tour hochladen“ gleich hoch mit und ohne Bucher: '+h);
 await pg.evaluate(()=>dayOpen(0));await pg.waitForSelector('#mDay:not([hidden])');
 ok(await pg.evaluate(()=>[...document.querySelectorAll('#mDay [data-k="by"]')].some(e=>e.value==='Benedikt')),'Blatt der Nacht: „Gebucht von“ weiter da');
 ok(!errs.length,'keine Skriptfehler '+errs.join(' | '));
 console.log(`${pass} bestanden, ${fail} fehlgeschlagen`);await b.close();srv.close();process.exit(fail?1:0)});
