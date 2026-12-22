/* Radpack-Test: kartenleiste – Aufruf: node tests/kartenleiste.test.js (Playwright + Chromium nötig)
   Knöpfe « » zur Start-/Zielkarte, unterwegs Sprung zur heutigen Etappe, langes Drücken ohne Ziehen verschiebt nichts */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8790,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const ctx=await b.newContext({viewport:{width:390,height:844},hasTouch:true});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.route(/amazonaws|nominatim|komoot|supabase\.co/,rt=>rt.abort());
 const iso=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE')};
 /* Tag 0 Anreise, Tag 1–12 Etappen, Tag 5 Ruhetag statt Etappe, letzter Tag Rückreise */
 const trip=(start,n=12)=>{const days=[{id:'a',type:'travel',from:'Daheim',to:'Ort0'}];
  for(let i=0;i<n;i++){if(i===4)days.push({id:'ru',type:'rest',from:'Ort4',to:'Ort4'});days.push({id:'r'+i,type:'ride',from:'Ort'+i,to:'Ort'+(i+1),km:60,up:500,dn:500,min:240,country:'Italien',acc:{status:i<3?'gebucht':'offen'}})}
  days.push({id:'z',type:'travel',from:'Ort'+n,to:'Daheim'});return {id:'kl',name:'Lang',start,persons:4,rooms:2,notes:'',todos:[],days}};
 const load=async t=>{await pg.evaluate(t=>{localStorage.setItem('bikepacking-planer-v2',JSON.stringify({trips:[t],active:t.id}))},t);await pg.reload();await pg.waitForSelector('#rail .day.start');await pg.waitForFunction(()=>!document.getElementById('spl'))/* 8.38: Startbild fängt Berührungen ab, bis es weg ist */};
 const vis=s=>pg.$eval(s,e=>!e.hidden&&getComputedStyle(e).display!=='none');
 const on=()=>pg.$eval('#rail .day.on',c=>c.classList.contains('start')?'start':c.classList.contains('ziel')?'ziel':'k'+c.dataset.k);
 await pg.goto('http://localhost:8790/');
 // Reise in der Zukunft: Startkarte, nur » sichtbar
 await load(trip(iso(20)));
 chk("Vor der Reise: Startkarte aktiv",await pg.evaluate(()=>SEL===null)&&(await on())==='start');
 chk('Auf der Startkarte: « versteckt, » sichtbar',!(await vis('.rnav.l'))&&await vis('.rnav.r'));
 await pg.tap('.rnav.r');await pg.waitForFunction(()=>{const r=$('#rail');return r.scrollLeft>=r.scrollWidth-r.clientWidth-2});
 chk('» springt zur Zielkarte',await pg.evaluate(()=>ZON&&SEL===null)&&(await on())==='ziel');
 await pg.waitForFunction(()=>document.querySelector('.rnav.r').hidden&&!document.querySelector('.rnav.l').hidden);chk('Auf der Zielkarte: » versteckt, « sichtbar',true);
 chk('Oben: Gesamte Tour',await pg.evaluate(()=>/Gesamte Tour/.test($('#rLbl').textContent)));
 await pg.waitForFunction(()=>Date.now()>LOCK);
 await pg.tap('.rnav.l');await pg.waitForFunction(()=>$('#rail').scrollLeft<=2);
 chk('« springt zur Startkarte',await pg.evaluate(()=>!ZON&&SEL===null)&&(await on())==='start');
 await pg.waitForFunction(()=>document.querySelector('.rnav.l').hidden);chk('Wieder auf der Startkarte: « versteckt',true);
 // in der Mitte: beide sichtbar
 await pg.waitForFunction(()=>Date.now()>LOCK);
 await pg.evaluate(()=>{const r=$('#rail'),c=r.querySelector('.day[data-k="5"]');r.scrollLeft=c.offsetLeft-(r.clientWidth-c.clientWidth)/2});
 await pg.waitForFunction(()=>SEL===5);chk('Mitte: beide Knöpfe sichtbar',await vis('.rnav.l')&&await vis('.rnav.r'));
 chk('Knöpfe liegen innerhalb des Bildschirms',await pg.evaluate(()=>[...document.querySelectorAll('.rnav')].every(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth})));
 // Unterwegs: heutige Etappe. Start vor 3 Tagen → heute = Tag 3 = Etappe 3 (k=2)
 await load(trip(iso(-3)));await pg.waitForFunction(()=>SEL===2);
 chk('Unterwegs: heutige Etappe 3 aktiv und oben angezeigt',(await on())==='k2'&&await pg.evaluate(()=>/Etappe 3/.test($('#rLbl').textContent)));
 chk('Heutige Karte steht in der Mitte',await pg.$eval('#rail .day[data-k="2"]',c=>{const b=c.getBoundingClientRect();return Math.abs(b.left+b.width/2-innerWidth/2)<30}));
 // Ruhetag heute (Tag 5) → nächste Etappe (Etappe 5, k=4)
 await load(trip(iso(-5)));await pg.waitForFunction(()=>SEL===4);chk('Ruhetag heute: nächste Etappe 5',(await on())==='k4');
 // Anreisetag heute → Etappe 1
 await load(trip(iso(0)));await pg.waitForFunction(()=>SEL===0);chk('Anreisetag heute: Etappe 1',(await on())==='k0');
 // Nach der Reise → Startkarte
 await load(trip(iso(-40)));chk('Nach der Reise: Startkarte',await pg.evaluate(()=>SEL===null&&!ZON)&&(await on())==='start');
 // Wechsel zur anderen Karte bleibt, bis die Reise neu geöffnet wird
 await load(trip(iso(-3)));await pg.waitForFunction(()=>SEL===2);
 await pg.evaluate(()=>{$('#rail').scrollLeft=0});await pg.waitForFunction(()=>SEL===null);
 await pg.evaluate(()=>render());chk('Neu zeichnen springt nicht erneut zu heute',await pg.evaluate(()=>SEL===null));
 // Langes Drücken (echter Touch) ohne Ziehen: nichts verschoben, keine Meldung
 await load(trip(iso(20)));const order=await pg.evaluate(()=>cur().days.map(d=>d.id).join());
 const cdp=await ctx.newCDPSession(pg);
 const press=async(sel,dx)=>{const bx=await (await pg.$(sel)).boundingBox();const x=bx.x+bx.width/2,y=bx.y+60;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await pg.waitForSelector('#rail .day.drag');
  if(dx){for(let s=1;s<=10;s++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*s/10,y}]})}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pg.waitForSelector('#rail .day.drag',{state:'detached'}).catch(()=>{});await pg.waitForFunction(()=>!document.querySelector('#rail .day.drag'))};
 for(const k of [0,4,11]){await pg.evaluate(k=>{const r=$('#rail'),c=r.querySelector(`.day[data-k="${k}"]`);r.scrollLeft=c.offsetLeft-(r.clientWidth-c.clientWidth)/2},k);await pg.waitForFunction(k=>SEL===k,k);
  await press(`#rail .day[data-k="${k}"]`,0);await press(`#rail .day[data-k="${k}"]`,7);await press(`#rail .day[data-k="${k}"]`,-7);
  chk(`Etappe ${k+1} lange gedrückt (still und mit Wackeln): Reihenfolge unverändert`,await pg.evaluate(o=>cur().days.map(d=>d.id).join()===o,order),await pg.evaluate(()=>cur().days.map(d=>d.id).join()));
  chk(`Etappe ${k+1}: keine Meldung „verschoben“`,!/verschoben/.test(await pg.textContent('#toast').catch(()=>'')))}
 // Echtes Ziehen geht weiter: Etappe 1 hinter Etappe 2 → Anreise bleibt vorn
 await pg.evaluate(()=>{$('#rail').scrollLeft=0;const r=$('#rail'),c=r.querySelector('.day[data-k="0"]');r.scrollLeft=c.offsetLeft-(r.clientWidth-c.clientWidth)/2});await pg.waitForFunction(()=>SEL===0);
 const w=await pg.$eval('#rail .day[data-k="0"]',c=>c.offsetWidth);await press('#rail .day[data-k="0"]',w+30);
 await pg.waitForFunction(o=>cur().days.map(d=>d.id).join()!==o,order);
 const ids=await pg.evaluate(()=>cur().days.map(d=>d.id));
 chk('Ziehen: Etappe 1 hinter Etappe 2, Anreise bleibt erster Tag',ids[0]==='a'&&ids[1]==='r1'&&ids[2]==='r0',ids.slice(0,4));
 // Ganz ans Ende ziehen per Funktion: landet vor der Rückreise
 await pg.evaluate(()=>{const r=$('#rail');dragStart(r.querySelector('.day[data-k="0"]'),10);dragMove(r.getBoundingClientRect().right+500);DR.to=11;dragEnd()});
 const ids2=await pg.evaluate(()=>cur().days.map(d=>d.id));
 chk('Ans Ende gezogen: vor der Rückreise',ids2[ids2.length-1]==='z'&&ids2[ids2.length-2]==='r1'&&ids2[0]==='a',ids2.slice(-3));
 // 8.53: Auch die erste und die letzte Karte stehen mittig (vorher 18 px links/rechts statt ~43)
 await load({...trip(iso(20),3),id:'km'});
 const mid=()=>pg.evaluate(()=>{const b=$('#rail .day.on').getBoundingClientRect();return [Math.round(b.left),Math.round(innerWidth-b.right)]});
 await pg.evaluate(()=>{$('#rail').scrollLeft=0});await pg.waitForFunction(()=>SEL===null&&!ZON&&$('#rail .day.start.on'));
 {const m=await mid();chk('Erste Karte (Start) mittig',Math.abs(m[0]-m[1])<=2&&m[0]>30,m)}
 await pg.waitForFunction(()=>Date.now()>LOCK);await pg.tap('.rnav.r');await pg.waitForFunction(()=>{const r=$('#rail');return ZON&&r.scrollLeft>=r.scrollWidth-r.clientWidth-2});
 {const m=await mid();chk('Letzte Karte (Ziel) mittig',Math.abs(m[0]-m[1])<=2&&m[0]>30,m)}
 await pg.waitForFunction(()=>Date.now()>LOCK);await pg.evaluate(()=>{const r=$('#rail'),c=r.querySelector('.day[data-k="1"]');r.scrollLeft=c.offsetLeft-(r.clientWidth-c.offsetWidth)/2});await pg.waitForFunction(()=>SEL===1);
 {const m=await mid();chk('Etappe mittig wie bisher',Math.abs(m[0]-m[1])<=2,m)}
 // Breiter Bildschirm, kurze Tour: alles passt → keine Knöpfe
 await pg.setViewportSize({width:1600,height:900});await load({...trip(iso(20),1),id:'k1'});
 chk('Alles sichtbar: keine Knöpfe',!(await vis('.rnav.l'))&&!(await vis('.rnav.r')),await pg.evaluate(()=>{const r=$('#rail');return [r.scrollWidth,r.clientWidth]}));
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
