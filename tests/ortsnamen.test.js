/* Radpack-Test: ortsnamen (8.78) – Ortsnamen aller Etappenkarten einer Reise in einer gemeinsamen Größe:
   passen alle in eine Zeile (≥ 77 % der Grundgröße), gilt die größte solche Größe; sonst Platz für zwei Zeilen auf allen Karten.
   Aufruf: node tests/ortsnamen.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m)};
const R=(id,from,to,c)=>({id,type:'ride',from,to,country:c,km:80,min:300,up:500,dn:500,acc:{status:'gebucht',name:'Hotel',pp:50}});
const mk=(id,a,stops,c)=>{const days=[{id:id+'a',type:'travel',from:'Köln',to:a,acc:{status:'entfällt'}}];let p=a;stops.forEach((s,i)=>{days.push(R(id+i,p,s,c));p=s});return {id,name:id,start:'2027-05-06',persons:4,rooms:2,days}};
const bre=mk('bre','Avranches',['Saint-Coulomb','Erquy','Tréveneuc','Trédrez-Locquémeau','Carantec','Plounéour-Brignogan-Plages','Saint-Pabu','Concarneau'],'Frankreich');
const alp=mk('alp','München',['Fall','Innsbruck','Landeck','Mals','Bozen','Rovereto','Verona'],'Italien');
const mit=mk('mit','Avranches',['Saint-Coulomb','Erquy','Paimpol'],'Frankreich');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8844,async()=>{
 const b=await chromium.launch();const errs=[];
 const open=async(t,vp={width:390,height:844},px)=>{const pg=await(await b.newContext({viewport:vp,timezoneId:'Europe/Berlin'})).newPage();pg.on('pageerror',e=>errs.push(e.message));
  await pg.route(/supabase|nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(([t,px])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}
   },[t,px]);
  if(px)await pg.route('http://localhost:8844/',rt=>rt.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(root,'index.html'),'utf8').replace('</head>',`<style>:root{--dt:${px}px!important}</style></head>`)}));
  await pg.goto('http://localhost:8844/');await pg.waitForFunction(n=>document.querySelectorAll('#rail .day.ride .dest').length===n,t.days.length-1);return pg};
 const read=pg=>pg.evaluate(()=>[...document.querySelectorAll('#rail .day.ride')].map(c=>{const T=c.getBoundingClientRect().top,e=c.querySelector('.dest'),cs=getComputedStyle(e),lh=parseFloat(cs.lineHeight);
  const s=document.createElement('span');s.textContent=e.textContent;s.style.cssText=`font:${cs.font};letter-spacing:${cs.letterSpacing};white-space:nowrap;position:absolute`;document.body.append(s);const nat=s.getBoundingClientRect().width;s.remove();
  const rg=document.createRange();rg.selectNodeContents(e);const lines=Math.round(rg.getBoundingClientRect().height/lh);
  return {n:e.textContent,fs:parseFloat(cs.fontSize),h:Math.round(e.getBoundingClientRect().height),lines,lh,one:nat<=e.clientWidth,st:Math.round(c.querySelector('.stats').getBoundingClientRect().top-T)}}));
 const same=(r,k)=>r.every(x=>x[k]===r[0][k]);
 let pg=await open(bre),r=await read(pg);
 ok(same(r,'fs')&&r[0].fs<39&&r[0].fs>=30,'Bretagne: alle Ortsnamen gleich groß, kleiner als 39 px, mindestens 30 px '+JSON.stringify(r.map(x=>x.fs)));
 ok(r.every(x=>x.lines<=2),'Bretagne: jeder Name höchstens zwei Zeilen '+JSON.stringify(r.map(x=>[x.n,x.lines])));
 ok(same(r,'h')&&Math.abs(r[0].h-2*r[0].lh)<=1,'Bretagne: alle Karten mit Platz für zwei Zeilen '+JSON.stringify(r.map(x=>x.h)));
 ok(same(r,'st'),'Bretagne: Kacheln auf allen Karten gleich hoch '+JSON.stringify(r.map(x=>x.st)));
 const f1=r[0].fs;ok(await pg.evaluate(f=>{const L=[...document.querySelectorAll('#rail .day.ride .dest')];L.forEach(e=>e.style.fontSize=(f+.5)+'px');const bad=L.some(e=>{const rg=document.createRange();rg.selectNodeContents(e);return rg.getBoundingClientRect().height>2.2*parseFloat(getComputedStyle(e).lineHeight)});destFit();return bad},f1),'Bretagne: 0,5 px größer bräche ein Name in drei Zeilen (größte mögliche Größe)');
 await pg.evaluate(()=>{const t=cur();t.days.forEach(d=>{if(d.type==='ride'&&d.to&&d.to.length>12)d.to='Brest';if(d.from&&d.from.length>12)d.from='Brest'});save();render()});
 await pg.waitForFunction(()=>![...document.querySelectorAll('#rail .day.ride .dest')].some(e=>e.textContent.length>12));r=await read(pg);
 ok(r.every(x=>x.fs===39&&x.lines===1)&&same(r,'h'),'Nach dem Umbenennen der langen Orte wieder 39 px in einer Zeile '+JSON.stringify(r.map(x=>[x.fs,x.h])));
 await pg.context().close();
 pg=await open(alp);r=await read(pg);
 ok(r.every(x=>x.fs===39&&x.lines===1&&x.one)&&same(r,'h'),'München–Verona: unverändert 39 px, eine Zeile '+JSON.stringify(r.map(x=>x.fs)));
 ok(await pg.evaluate(()=>[...document.querySelectorAll('#rail .day.ride .dest')].every(e=>!e.style.fontSize&&!e.style.minHeight)),'München–Verona: keine eingesetzte Größe oder Höhe');
 ok(same(r,'st'),'München–Verona: Kacheln gleich hoch');await pg.context().close();
 pg=await open(mit);r=await read(pg);
 ok(same(r,'fs')&&r[0].fs<39&&r[0].fs>=30&&r.every(x=>x.lines===1&&x.one)&&same(r,'h'),'Saint-Coulomb knapp zu lang: alle etwas kleiner in einer Zeile '+JSON.stringify(r.map(x=>[x.fs,x.lines])));await pg.context().close();
 pg=await open(bre,{width:390,height:844},6);r=await read(pg);
 ok(same(r,'fs')&&r.every(x=>x.lines<=2)&&same(r,'h')&&same(r,'st'),'Größte iPhone-Textgröße (+6): gleich groß, höchstens zwei Zeilen, gleich hoch '+JSON.stringify(r.map(x=>[x.fs,x.lines,x.h,x.st])));await pg.context().close();
 pg=await open(bre,{width:1440,height:900});r=await read(pg);
 ok(same(r,'fs')&&r.every(x=>x.lines<=2)&&same(r,'h')&&same(r,'st'),'Mac: gleich groß, höchstens zwei Zeilen, gleich hoch '+JSON.stringify(r.map(x=>x.fs)));
 await pg.setViewportSize({width:390,height:844});await pg.waitForFunction(()=>innerWidth===390);await pg.waitForTimeout(100);r=await read(pg);
 ok(same(r,'fs')&&r.every(x=>x.lines<=2)&&same(r,'h'),'Fenster schmaler gezogen: neu gemessen '+JSON.stringify(r.map(x=>x.fs)));await pg.context().close();
 ok(!errs.length,'keine Skriptfehler '+errs.join(' | '));
 console.log(`${pass} bestanden, ${fail} fehlgeschlagen`);await b.close();srv.close();process.exit(fail?1:0)});
