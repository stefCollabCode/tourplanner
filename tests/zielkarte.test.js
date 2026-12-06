/* Radpack-Test: zielkarte – Aufruf: node tests/zielkarte.test.js (Playwright + Chromium nötig)
   Zielkarte nach der letzten Etappe (gefahrene Gesamtwerte, „Angekommen …“ je Person) und „Gefahrene Tour“ je Etappe */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),os=require('os'),path=require('path');const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8772,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const pg=await b.newPage({viewport:{width:390,height:844}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.route(/amazonaws|nominatim|komoot|supabase\.co/,rt=>rt.abort());
 const iso=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE')};
 const trip=(start,extra={})=>({id:'zk1',name:'Probe',start,persons:4,rooms:2,notes:'',todos:[],...extra,days:[
  {id:'r1',type:'ride',from:'Aheim',to:'Bedorf',km:78,up:1450,dn:1200,min:330,country:'Österreich'},
  {id:'r2',type:'ride',from:'Bedorf',to:'Cestadt',km:72,up:1600,dn:1100,min:320,country:'Italien'},
  {id:'r3',type:'ride',from:'Cestadt',to:'Zielhausen',km:50,up:500,dn:900,min:200,country:'Italien'},...(extra.days||[])]});
 const load=async t=>{await pg.evaluate(t=>{localStorage.setItem('bikepacking-planer-v2',JSON.stringify({trips:[t],active:t.id}))},t);await pg.reload();await pg.waitForSelector('#rail .day.ziel')};
 const toZiel=async()=>{await pg.evaluate(()=>{const r=$('#rail');r.scrollLeft=r.scrollWidth});await pg.waitForFunction(()=>ZON&&document.querySelector('#rail .day.ziel.on'))};
 const ziel=()=>pg.$eval('#rail .day.ziel',c=>({txt:c.innerText,last:c===c.parentElement.lastElementChild,plan:!!c.querySelector('.svals.plan')}));
 await pg.goto('http://localhost:8772/');
 // Vor der Reise
 await load(trip(iso(20)));let z=await ziel();
 chk('Zielkarte steht nach der letzten Etappe',z.last&&(await pg.$$eval('#rail .day',c=>c.map(x=>x.className.match(/start|ride|ziel/)[0]).join())==='start,ride,ride,ride,ziel'));
 chk('Vor der Reise: „geplant“, Zielort, Planwerte blass, 0 von 3',/geplant/i.test(z.txt)&&/Zielhausen/.test(z.txt)&&/aus Aheim/.test(z.txt)&&z.plan&&/0 von 3 Etappen gefahren/.test(z.txt)&&/200/.test(z.txt),z.txt);
 chk('Angekommen: eigener Platz zum Schreiben',/Angekommen/i.test(z.txt)&&/Du/.test(z.txt)&&/antippen zum Schreiben/.test(z.txt),z.txt);
 chk('Knopf auch vor dem Etappentag sichtbar',(await pg.$$('#rail .day.ride .upb')).length===3);
 chk('Knopf steht unter der Unterkunft',await pg.$$eval('#rail .day.ride',C=>C.every(c=>{const u=c.querySelector('.upb'),s=c.querySelector('.stay');return u&&(!s||(s.compareDocumentPosition(u)&Node.DOCUMENT_POSITION_FOLLOWING))&&c.lastElementChild===u})));
 await pg.click('#rail .day[data-k="0"] .upb');await pg.waitForFunction(()=>/erst ab dem Etappentag/.test($('#toast').textContent));
 chk('Vor dem Etappentag: Hinweis statt Blatt',await pg.$eval('#mDone',m=>m.hidden));
 await toZiel();chk('Zielkarte aktiv: oben Gesamte Tour · geplant',await pg.evaluate(()=>/Gesamte Tour · geplant/.test($('#rLbl').textContent)&&/^200,0/.test($('#rKm').textContent)));
 chk('Etappe aktiv: oben „geplant“',await pg.evaluate(()=>{setSel(1);return /Etappe 2 · geplant/.test($('#rLbl').textContent)}));
 // Nach der Reise: von Hand eintragen
 await load(trip(iso(-10)));
 chk('Nach dem Etappentag: Knopf „Gefahrene Tour hochladen“ an jeder Etappe',(await pg.$$('#rail .day.ride .upb')).length===3);
 await pg.click('#rail .day[data-k="1"] .upb');await pg.waitForSelector('#mDone:not([hidden])');
 chk('Blatt: Titel und drei Wege',/Etappe 2/.test(await pg.textContent('#gdTitle'))&&/Komoot-Tour/.test(await pg.textContent('#gdBody'))&&/GPX-Datei/.test(await pg.textContent('#gdBody'))&&/Von Hand/.test(await pg.textContent('#gdBody')));
 chk('Ohne Mitreisende kein „Gilt für“',!(await pg.$('#gdBody [data-act="gd-who"]')));
 await pg.click('[data-act="gd-hand"]');await pg.fill('#gdKm','74,3');await pg.fill('#gdMin','5:41');await pg.fill('#gdUp','1652');await pg.fill('#gdDn','1140');
 // Escape mit Änderung → Rückfrage, weiter bearbeiten
 await pg.keyboard.press('Escape');await pg.waitForSelector('#mAsk');await pg.click('#mAsk [data-v=back]');chk('Escape mit Eingaben fragt nach',!(await pg.$eval('#mDone',m=>m.hidden)));
 await pg.click('[data-act="gd-save"]');await pg.waitForSelector('#mDone',{state:'hidden'});
 const c2=await pg.$eval('#rail .day[data-k="1"]',c=>c.innerText);
 chk('Etappe zeigt gefahrene Werte mit Hinweis',/Gefahren/i.test(c2)&&/74,3/.test(c2)&&/5:41/.test(c2)&&/1\.652/.test(c2)&&/geplant 72,0 km/.test(c2)&&!/Gefahrene Tour hochladen/.test(c2),c2);
 chk('Oben bleiben die geplanten Werte',await pg.evaluate(()=>{setSel(1);return /^72,0/.test($('#rKm').textContent)&&/1\.600/.test($('#rSide').textContent)}));
 z=await ziel();chk('Zielkarte: geschafft, 1 von 3, Summe mit gefahrenen Werten (202 km)',/geschafft/i.test(z.txt)&&/1 von 3 Etappen gefahren · Rest geplant/.test(z.txt)&&/202/.test(z.txt)&&!z.plan,z.txt);
 chk('Gespeichert unter eigenem Schlüssel',await pg.evaluate(()=>{const g=cur().days[1].done;return g&&g.ich&&g.ich.km===74.3&&g.ich.min===341&&g.ich.src==='hand'}));
 // GPX
 const gpx=`<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Tag 1</name><trkseg>${[0,1,2,3,4].map(k=>`<trkpt lat="${47+k*0.05}" lon="11"><ele>${600+k*100}</ele><time>2027-07-10T${String(8+k).padStart(2,"0")}:00:00Z</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
 const gf=path.join(os.tmpdir(),'zk-tag1.gpx');fs.writeFileSync(gf,gpx);
 await pg.click('#rail .day[data-k="0"] .upb');await pg.waitForSelector('#mDone:not([hidden])');await pg.setInputFiles('#fileDone',gf);await pg.waitForSelector('#mDone',{state:'hidden'});
 const g1=await pg.evaluate(()=>cur().days[0].done.ich);
 chk('GPX: km, Zeit, hm und Profil übernommen',g1.src==='gpx'&&g1.km>22&&g1.km<23&&g1.min===240&&g1.up===400&&Array.isArray(g1.alt),g1);
 // Komoot (Abruf nachgebildet)
 await pg.evaluate(()=>{window.komootTours=async()=>[{km:51.2,min:205,up:520,dn:910,alt:[500,700,600]}]});
 await pg.click('#rail .day[data-k="2"] .upb');await pg.waitForSelector('#mDone:not([hidden])');await pg.click('[data-act="gd-komoot"]');
 await pg.fill('#gdLink','https://www.komoot.com/de-de/tour/123456');await pg.click('[data-act="gd-kload"]');await pg.waitForSelector('#mDone',{state:'hidden'});
 chk('Komoot: Werte und Tour-Nr. übernommen',await pg.evaluate(()=>{const g=cur().days[2].done.ich;return g.src==='komoot'&&g.km===51.2&&g.tour==='123456'}));
 z=await ziel();chk('Zielkarte: 3 von 3 gefahren, ohne „Rest geplant“',/3 von 3 Etappen gefahren/.test(z.txt)&&!/Rest geplant/.test(z.txt),z.txt);
 // Löschen
 await pg.click('#rail .day[data-k="2"] .gtag');await pg.waitForSelector('#mDone:not([hidden])');chk('Blatt zeigt eingetragene Werte',/Eingetragen:.*51,2 km/.test(await pg.textContent('#gdBody')));
 await pg.click('[data-act="gd-del"]');await pg.waitForSelector('#mDone',{state:'hidden'});
 chk('Löschen: Etappe wieder mit Knopf, Daten weg',!!(await pg.$('#rail .day[data-k="2"] .upb'))&&await pg.evaluate(()=>cur().days[2].done===undefined));
 // Angekommen
 await toZiel();await pg.click('#rail .day.ziel');await pg.waitForSelector('#mFin:not([hidden])');
 await pg.fill('#finTxt','Was für eine Woche!\nNächstes Jahr wieder.');await pg.keyboard.press('Escape');await pg.waitForSelector('#mAsk');await pg.click('#mAsk [data-v=back]');
 await pg.click('[data-act="fin-save"]');await pg.waitForSelector('#mFin',{state:'hidden'});
 z=await ziel();chk('Angekommen: Text auf der Zielkarte',/Was für eine Woche!/.test(z.txt),z.txt);
 chk('Nach dem Speichern bleibt die Zielkarte aktiv',await pg.evaluate(()=>ZON&&document.querySelector('#rail .day.ziel.on')&&/Gesamte Tour · geplant/.test($('#rLbl').textContent)));
 // Werte der Erstellerin für alle; eigene gehen vor
 await load(trip(iso(-10),{fin:{'b@example.org':'Pizza in Bormio!'}}));
 await pg.evaluate(()=>{const t=cur();t.days[0].done={'*':{km:80,min:300,up:1500,dn:1250,src:'hand'}};t.days[1].done={'*':{km:70,min:300,up:1500,dn:1000,src:'hand'},ich:{km:75,min:310,up:1600,dn:1100,src:'gpx'}};save();render()});
 const v=await pg.evaluate(()=>[...document.querySelectorAll('#rail .day.ride .stats b')].slice(0,8).map(x=>x.textContent));
 chk('„Alle“-Werte gelten, eigene gehen vor',v[0]==='80,0'&&v[4]==='75,0',v);
 z=await ziel();chk('Text einer anderen Person steht auf der Zielkarte',/Pizza in Bormio!/.test(z.txt),z.txt);
 // Zusammenführen: verschiedene Personen, verschiedene Schlüssel
 const m=await pg.evaluate(()=>{const base={fin:{},done:{}},mine={fin:{ich:'A'},done:{ich:{km:1}}},theirs={fin:{'b@x.de':'B'},done:{'b@x.de':{km:2}}};return merge3(base,mine,theirs)});
 chk('Abgleich: Texte und Werte beider Personen bleiben',m.fin.ich==='A'&&m.fin['b@x.de']==='B'&&m.done.ich.km===1&&m.done['b@x.de'].km===2,m);
 // Bereinigung
 const fx=await pg.evaluate(()=>{const t=fixTrip({fin:{ich:'  ok ',x:'',y:{a:1}},days:[{type:'ride',done:{ich:{km:'12,5',up:'x',src:'evil',alt:[1,'a']},q:5,z:{km:-3}}},{type:'rest',done:{ich:{km:3}}}]});return {fin:t.fin,d0:t.days[0].done,d1:t.days[1].done}});
 chk('Kaputte Daten werden bereinigt',fx.fin&&fx.fin.ich==='ok'&&Object.keys(fx.fin).length===1&&fx.d0&&Object.keys(fx.d0).join()==='ich'&&fx.d0.ich.km===12.5&&fx.d0.ich.up===null&&fx.d0.ich.src==='hand'&&!fx.d0.ich.alt&&fx.d1===undefined,fx);
 // Zielkarte nicht verschiebbar
 await toZiel();const bx=await (await pg.$('#rail .day.ziel')).boundingBox();await pg.mouse.move(bx.x+40,bx.y+60);await pg.mouse.down();await pg.mouse.move(bx.x-150,bx.y+60,{steps:8});
 chk('Zielkarte: kein Ziehen',!(await pg.$('#rail .day.drag')));await pg.mouse.up();
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
