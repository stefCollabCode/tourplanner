/* Radpack-Test: startkarte – Aufruf: node tests/startkarte.test.js (Playwright + Chromium nötig)
   Startkarte vor Etappe 1 (Gesamtwerte, Briefing, Countdown) und oben die Werte der aktiven Etappe */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8771,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const pg=await b.newPage({viewport:{width:390,height:844}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.route(/amazonaws|nominatim|komoot|supabase\.co/,rt=>rt.abort());
 const iso=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE')};
 const trip=(start,notes)=>({id:'st1',name:'Probe',start,persons:4,rooms:2,notes,todos:[],days:[
  {id:'a',type:'travel',from:'Daheim',to:'Aheim'},
  {id:'r1',type:'ride',from:'Aheim',to:'Bedorf',km:78,up:1450,dn:1200,min:330,country:'Österreich',acc:{name:'H1',status:'gebucht'}},
  {id:'r2',type:'ride',from:'Bedorf',to:'Cestadt',km:72,up:1600,dn:1100,min:320,country:'Italien',acc:{status:'offen'}},
  {id:'r3',type:'ride',from:'Cestadt',to:'Zielhausen',km:50,up:500,dn:900,min:200,country:'Italien'}]});
 const load=async t=>{await pg.evaluate(t=>{localStorage.setItem('bikepacking-planer-v2',JSON.stringify({trips:[t],active:t.id}))},t);await pg.reload();await pg.waitForSelector('#rail .day.start')};
 await pg.goto('http://localhost:8771/');
 await load(trip(iso(10),'Treffpunkt 7:45 am Bahnhof <b>Gleis 1</b>'));
 const card=()=>pg.$eval('#rail .day.start',c=>({txt:c.innerText,first:c===c.parentElement.firstElementChild,on:c.classList.contains('on'),html:c.querySelector('.brief').innerHTML}));
 let c=await card();
 chk('Startkarte steht vor Etappe 1 und ist aktiv',c.first&&c.on,c);
 chk('Start → Ziel',/Aheim/.test(c.txt)&&/bis Zielhausen/.test(c.txt),c.txt);
 chk('Gesamtwerte: 200 km, 3.550 hm rauf, 3.200 hm runter, 14 h',/200\s*km/.test(c.txt)&&/3\.550/.test(c.txt)&&/3\.200/.test(c.txt)&&/14/.test(c.txt),c.txt);
 chk('Etappen, Nächte, Buchungsstand, Länder',/3\s*Etappen/.test(c.txt)&&/1 gebucht, 2 offen/.test(c.txt)&&/Österreich/.test(c.txt)&&/Italien/.test(c.txt),c.txt);
 chk('Briefing steht drin, HTML maskiert',/Es geht los …/i.test(c.txt)&&/Treffpunkt 7:45/.test(c.txt)&&c.html.includes('&lt;b&gt;'),c.html);
 chk('Startkarte ohne farbigen Rand',await pg.$eval('#rail .day.start',c=>getComputedStyle(c,'::before').display==='none'));
 chk('Text wird nicht gekürzt',await pg.$eval('#rail .day.start .brief p',p=>p.scrollHeight<=p.clientHeight+1&&getComputedStyle(p).webkitLineClamp==='none'));
 chk('Countdown: noch 10 Tage',/noch 10 Tage/i.test(c.txt),c.txt);
 chk('Kein Beschreibungs-Hinweis mehr unter dem Grat',!(await pg.$('.ridgebox > p.hint')));
 chk('Oben: Gesamte Tour 200 km',await pg.evaluate(()=>/Gesamte Tour/.test($('#rLbl').textContent)&&/^200,0/.test($('#rKm').textContent)));
 // Etappe 2 aktiv → oben deren Werte
 await pg.evaluate(()=>{const r=$('#rail'),c=r.querySelector('.day[data-k="1"]');r.scrollLeft=c.offsetLeft-(r.clientWidth-c.clientWidth)/2});
 await pg.waitForFunction(()=>SEL===1&&document.querySelector('#rail .day[data-k="1"]').classList.contains('on'));
 const top=await pg.evaluate(()=>({l:$('#rLbl').textContent,k:$('#rKm').textContent,s:$('#rSide').textContent}));
 chk('Etappe 2 aktiv: oben Etappe 2 mit 72 km und 1.600 hm',/Etappe 2/.test(top.l)&&/Bedorf → Cestadt/.test(top.l)&&/^72,0/.test(top.k)&&/1\.600/.test(top.s)&&/5:20 h/.test(top.s),top);
 // zurück zur Startkarte → wieder Gesamtwerte
 await pg.evaluate(()=>{$('#rail').scrollLeft=0});
 await pg.waitForFunction(()=>SEL===null&&document.querySelector('#rail .day.start').classList.contains('on'));
 chk('Zurück auf Startkarte: oben wieder Gesamte Tour',await pg.evaluate(()=>/Gesamte Tour/.test($('#rLbl').textContent)&&/^200,0/.test($('#rKm').textContent)));
 // Grat antippen wählt Etappe 3
 await pg.click('#ridge [data-rk="2"]');await pg.waitForFunction(()=>SEL===2&&/^50,0/.test($('#rKm').textContent));chk('Grat antippen: oben Etappe 3',true);
 // Antippen öffnet Bearbeiten mit Briefing-Feld im Fokus
 await pg.waitForFunction(()=>Date.now()>LOCK);await pg.evaluate(()=>{$('#rail').scrollLeft=0});await pg.waitForFunction(()=>SEL===null);
 await pg.click('#rail .day.start');await pg.waitForSelector('#mWiz:not([hidden])');
 await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='wNotes').catch(()=>{});chk('Antippen öffnet Bearbeiten, Fokus im Text',await pg.evaluate(()=>document.activeElement&&document.activeElement.id==='wNotes'));
 await pg.fill('#wNotes','Neues Briefing');await pg.click('#wSave');await pg.waitForFunction(()=>/Neues Briefing/.test(document.querySelector('#rail .day.start').textContent));
 chk('Gespeichertes Briefing erscheint auf der Startkarte',true);
 // Tastatur
 await pg.focus('#rail .day.start');await pg.keyboard.press('Enter');await pg.waitForSelector('#mWiz:not([hidden])');chk('Enter auf der Startkarte öffnet Bearbeiten',true);
 await pg.keyboard.press('Escape');await pg.waitForSelector('#mWiz',{state:'hidden'});
 // Startkarte lässt sich nicht verschieben; Etappen-Verschieben unverändert
 const bx=await (await pg.$('#rail .day.start')).boundingBox();await pg.mouse.move(bx.x+40,bx.y+40);await pg.mouse.down();await pg.mouse.move(bx.x+200,bx.y+40,{steps:8});
 chk('Startkarte: kein Ziehen',!(await pg.$('#rail .day.drag')));await pg.mouse.up();
 chk('Reihenfolge unverändert',await pg.evaluate(()=>cur().days.map(d=>d.id).join()==='a,r1,r2,r3'));
 // Countdown-Texte
 const cd=async n=>{await load(trip(iso(n),''));return pg.$eval('#rail .day.start .cd',e=>e.textContent)};
 chk('Countdown morgen',/morgen/.test(await cd(1)));chk('Countdown heute',/heute/.test(await cd(0)));
 chk('Unterwegs: Tag 2',/Tag 2/.test(await cd(-1)));chk('Nach der Reise: leer',(await cd(-30))==='');
 chk('Ohne Briefing: Hinweis zum Schreiben',/Noch kein Text/.test(await pg.$eval('#rail .day.start',c=>c.textContent)));
 // Ohne Etappen: keine Leiste, Beschreibung als Hinweis
 await pg.evaluate(()=>{localStorage.setItem('bikepacking-planer-v2',JSON.stringify({trips:[{id:'x',name:'Leer',start:'',notes:'Nur Notiz',days:[],todos:[]}],active:'x'}))});await pg.reload();
 await pg.waitForSelector('.ridgebox');chk('Ohne Etappen: keine Startkarte, Notiz als Hinweis',!(await pg.$('#rail'))&&/Nur Notiz/.test(await pg.textContent('.ridgebox')));
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
