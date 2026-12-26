/* Radpack-Test: fruehstueck (8.72) – „Frühstück inklusive“ als ☕️ auf der Etappenkarte, in der Nächte-Liste und in der Kostenaufstellung,
   mit Text für VoiceOver und Maus-Hinweis; „ohne Frühstück“ zeigt nichts (8.74), Camping zeigt kein Croissant.
   Aufruf: node tests/fruehstueck.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),seed=require('./lib/seed.js');let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m)};
const t=JSON.parse(JSON.stringify(seed.trips[0]));t.tent=true;
Object.assign(t.days[0].acc,{bf:'ja'});Object.assign(t.days[1].acc,{bf:'nein'});Object.assign(t.days[2].acc,{bf:'ja',kind:'camp',name:'Camping am See'});
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8841,async()=>{
 const b=await chromium.launch();const errs=[];
 const pg=await(await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.route(/supabase|nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.addInitScript(t=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},t);
 await pg.goto('http://localhost:8841/');await pg.waitForFunction(()=>document.querySelector('#rail .day .stay'));
 const card=i=>pg.evaluate(i=>{const s=document.querySelector(`#rail .day[data-i="${i}"] .stay`);return s?{txt:s.textContent,bf:s.querySelectorAll('.bfc').length}:null},i);
 let c=await card(0);ok(c&&c.bf===1&&c.txt.includes('☕️'),'Karte mit Frühstück: Croissant');
 ok(c&&!c.txt.includes('Frühstück inkl.'),'Karte: kein Text „Frühstück inkl.“ mehr');
 c=await card(1);ok(c&&c.bf===0&&!/Frühstück/.test(c.txt),'ohne Frühstück: kein Text, keine Tasse (8.74)');
 c=await card(3);ok(c&&c.bf===0&&!/Frühstück/.test(c.txt),'ohne Angabe: kein Text, keine Tasse');
 c=await card(2);ok(c&&c.bf===0&&c.txt.includes('Camping'),'Camping: kein Croissant');
 ok(await pg.evaluate(()=>[...document.querySelectorAll('.bfc')].every(e=>e.title==='Frühstück inklusive'&&e.querySelector('[aria-hidden="true"]').textContent==='☕️'&&e.querySelector('.sr').textContent==='Frühstück inklusive')),'VoiceOver liest „Frühstück inklusive“, Emoji ausgeblendet, Maus-Hinweis');
 await pg.click('[data-go="naechte"]');await pg.waitForSelector('.nrow');
 const rows=await pg.evaluate(()=>[...document.querySelectorAll('.nrow')].map(r=>r.querySelectorAll('.bfc').length));
 ok(rows[0]===1&&rows[1]===0&&rows[2]===0&&rows.slice(3).every(x=>x===0),'Nächte-Liste: Croissant nur bei Frühstück, nicht bei Camping: '+rows);
 const tab=await pg.evaluate(()=>[...document.querySelectorAll('details.det tbody tr')].map(r=>r.querySelectorAll('.bfc').length));
 ok(tab[0]===1&&tab.slice(1).every(x=>x===0),'Kostenaufstellung: Croissant neben der Unterkunft: '+tab);
 ok(await pg.evaluate(()=>{const e=document.querySelector('.nrow .bfc');return e&&parseFloat(getComputedStyle(e).fontSize)>=11&&getComputedStyle(e).whiteSpace==='nowrap'}),'Größe ≥ 11 pt, bricht nicht um');
 ok(!errs.length,'keine Skriptfehler '+errs.join(' | '));
 console.log(`${pass} bestanden, ${fail} fehlgeschlagen`);await b.close();srv.close();process.exit(fail?1:0)});
