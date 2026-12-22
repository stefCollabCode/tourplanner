/* Radpack-Test: breit – Aufruf: node tests/breit.test.js (Playwright + Chromium nötig)
   8.61: beim Öffnen am Mac (Leiste ganz links) gleich Packliste mit Foto, nicht nur der Rahmen.
   8.60: Profil ab 900 px (angemeldet) rechts neben dem Foto, immer sichtbar, springt nicht.
   8.59 Mac-Ansicht (ab 900 px): Radfoto links über der Packlistenkarte, so breit wie sie, 16:9, unten bündig;
   flacheres Höhenprofil (viewBox-Höhe 180); Kartenleiste über die ganze Fensterbreite, erste Karte bündig mit dem Inhalt;
   kein waagerechtes Scrollen der Seite; Kartenleiste springt nicht; iPhone (390 px) unverändert. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'anna@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const st=[['A','B',83,637,390],['B','C',83,700,800],['C','D',82,500,300],['D','E',58,1100,300],['E','F',85,400,1500],['F','G',95,300,500],['G','H',112,200,300]];
const trip={id:'r1',name:'Radtour',start:iso(30),persons:2,days:st.map((s,i)=>({id:'d'+i,type:'ride',from:s[0],to:s[1],km:s[2],up:s[3],dn:s[4]}))};
/* kleines 16:9-Bild als Gerätekopie des Radfotos */
const handler=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:'r1',data:trip,version:1,owner:'u1'}]);
 if(q.table==='trips'&&q.op==='update')return out([{version:2}]);
 if(q.table==='trip_members')return out([]);
 if(q.table==='profiles'&&q.op==='select')return out([{id:'u1',email:me.email,fig:null,nick:'Speiche',pack:null}]);
 return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8831,async()=>{
 const b=await chromium.launch();const errs=[];let jpg='';
 const mk=async(w,h)=>{const pg=await (await b.newContext({viewport:{width:w,height:h}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
  const stor=async s=>{const q=JSON.parse(s);return JSON.stringify(q.op==='download'?{data:{d:jpg,ct:'image/jpeg'},error:null}:{data:null,error:null})};
  await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__stor',stor);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(([l,t])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}));localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},[me,trip]);
  await pg.goto('http://localhost:8831/');await pg.waitForFunction(()=>document.querySelector('#rail .day.pack')&&document.querySelector('#rail .day.start')&&AUTHOK&&Date.now()>LOCK);
  if(!jpg){jpg=await pg.evaluate(()=>{const c=document.createElement('canvas');c.width=1200;c.height=675;const x=c.getContext('2d');x.fillStyle='#38a';x.fillRect(0,0,1200,675);return c.toDataURL('image/jpeg',.8).split(',')[1]});
   await pg.evaluate(d=>{RAD={u:USER.id,d:'data:image/jpeg;base64,'+d};radShow()},jpg)}
  else await pg.waitForSelector('#radph img');
  return pg};
 const toPack=pg=>pg.waitForFunction(()=>{const r=$('#rail');if(r.scrollLeft>0)r.scrollTo({left:0,behavior:'instant'});else r.dispatchEvent(new Event('scroll'));return PON&&$('#tour').classList.contains('pon')},null,{polling:300});
 const box=(pg,s)=>pg.evaluate(s=>{const r=document.querySelector(s).getBoundingClientRect();return {l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height)}},s);
 try{
 /* ---- Mac, breites Fenster ---- */
 let pg=await mk(1663,1000);
 /* 8.61: gleich nach dem Öffnen (ohne Wischen) ist die Packliste ganz links aktiv – Rahmen, Kopf und Foto passen zusammen */
 await pg.waitForSelector('#radph img');
 {const st=await pg.evaluate(()=>({PON,on:$('#rail .day.on')?.classList.contains('pack'),lbl:$('#rLbl').textContent,vis:getComputedStyle($('#radph')).visibility,sl:$('#rail').scrollLeft}));
  chk('Mac (8.61): beim Öffnen Packliste aktiv, Foto sofort sichtbar, Kopf „Packliste“',st.PON&&st.on&&/Packliste/.test(st.lbl)&&st.vis==='visible'&&st.sl<=2,st)}await toPack(pg);await pg.waitForSelector('#radph img');
 {const f=await box(pg,'#radph'),c=await box(pg,'#rail .day.pack'),g=await box(pg,'#tour .rgraph');
  chk('Mac: Foto links bündig über der Packlistenkarte (nicht mehr mittig)',Math.abs(f.l-c.l)<=1,[f,c]);
  chk('Mac: Foto so breit wie die Karte',Math.abs(f.w-c.w)<=1,[f.w,c.w]);
  chk('Mac: Foto im Format 16:9',Math.abs(f.w/f.h-16/9)<.03,f);
  chk('Mac: Foto unten bündig mit dem Platz des Höhenprofils',Math.abs(f.b-g.b)<=1,[f,g])}
 {const h=await box(pg,'#rwrap');chk('Mac: Profil flach (etwa 190 px hoch, 8.59/8.60)',h.h>=170&&h.h<=200,h)}
 /* 8.60: Profil auch bei aktiver Packliste sichtbar, rechts neben dem Foto über den übrigen Karten */
 {const v=await pg.evaluate(()=>{const e=$('#rwrap'),c=getComputedStyle(e);return [c.visibility,+c.opacity]});chk('Mac (8.60): Profil bei aktiver Packliste sichtbar',v[0]==='visible'&&v[1]===1,v)}
 {const w=await box(pg,'#rwrap'),f=await box(pg,'#radph'),s=await box(pg,'#rail .day.start'),k=await box(pg,'#rKm');
  chk('Mac (8.60): Profil rechts neben dem Foto, bündig mit der Startkarte, nicht überdeckt',w.l>=f.r&&Math.abs(w.l-s.l)<=1,[w,f,s]);
  chk('Mac (8.60): Profil endet am rechten Inhaltsrand',Math.abs(w.r-(k.l+1224))<=2,[w.r,k.l])}
 const pr0=await box(pg,'#rwrap');
 {const r=await box(pg,'#rail'),c=await box(pg,'#rail .day.pack'),k=await box(pg,'#rKm');
  chk('Mac: Kartenleiste über die ganze Fensterbreite',r.l===0&&r.w===1663,r);
  chk('Mac: erste Karte bündig mit dem Inhalt (große Zahl)',Math.abs(c.l-k.l)<=1,[c.l,k.l])}
 {const s=await pg.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);chk('Mac: Seite scrollt nicht waagerecht',s[0]<=s[1],s)}
 {const a=(await box(pg,'#rail')).t;await pg.evaluate(()=>railEnd(false));await pg.waitForFunction(()=>!PON);const s0=(await box(pg,'#rail')).t;await pg.evaluate(()=>setSel(2));const e=(await box(pg,'#rail')).t;
  chk('Mac: Kartenleiste bei Packliste, Start und Etappe auf gleicher Höhe',a===s0&&s0===e,[a,s0,e]);
  const pr1=await box(pg,'#rwrap');chk('Mac (8.60): Profil springt nicht (Packliste und Etappe gleiche Lage und Größe)',JSON.stringify(pr0)===JSON.stringify(pr1),[pr0,pr1]);
  chk('Mac (8.60): bei der Etappe ist das Foto ausgeblendet',await pg.evaluate(()=>getComputedStyle($('#radph')).visibility==='hidden'));
  await pg.evaluate(()=>{PON=true;setSel(null);const t=$('#tour');t.classList.add('pmix');t.style.setProperty('--pf','.5')});const pm=await box(pg,'#rwrap');
  chk('Mac (8.60): beim Wischen bleibt das Profil voll sichtbar an seiner Stelle',JSON.stringify(pm)===JSON.stringify(pr0)&&await pg.evaluate(()=>+getComputedStyle($('#rwrap')).opacity===1),[pm,pr0]);
  await pg.evaluate(()=>{const t=$('#tour');t.classList.remove('pmix');t.style.removeProperty('--pf');railEnd(false)});await pg.waitForFunction(()=>!PON)}
 /* Fenster verkleinern: unter 900 px wieder wie am iPhone (Profil 250) */
 await pg.setViewportSize({width:700,height:900});await pg.waitForFunction(()=>/ 250$/.test($('#ridge').getAttribute('viewBox')),null,{timeout:5000}).catch(()=>{});
 chk('Fenster unter 900 px: Profil wieder in alter Höhe (250), unter dem Foto statt daneben',await pg.evaluate(()=>parseFloat(getComputedStyle($('#rwrap')).marginLeft)===0));
 chk('Fenster unter 900 px: Profil wieder in alter Höhe (250)',/ 250$/.test(await pg.evaluate(()=>$('#ridge').getAttribute('viewBox'))));
 await pg.context().close();
 /* ---- mittlere Breite 1024: Foto passt in den Platz ---- */
 pg=await mk(1024,800);await toPack(pg);
 {const f=await box(pg,'#radph'),k=await box(pg,'#rKm'),c=await box(pg,'#rail .day.pack');chk('1024 px: Foto ragt nicht in die große Zahl, steht über der Karte',f.t>=k.b&&Math.abs(f.l-c.l)<=1&&f.b<=c.t,[f,k,c])}
 {const s=await pg.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);chk('1024 px: Seite scrollt nicht waagerecht',s[0]<=s[1],s)}
 await pg.context().close();
 /* ---- Mac ohne Anmeldung: kein Foto, Profil über die ganze Breite wie in 8.59 ---- */
 {const c=await b.newContext({viewport:{width:1663,height:1000}});const p2=await c.newPage();p2.on('pageerror',e=>errs.push(e.message));
  await p2.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await p2.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await p2.exposeFunction('__sb',handler);await p2.exposeFunction('__stor',async()=>'{"data":null,"error":null}');await p2.exposeFunction('__auth',()=>JSON.stringify({user:null}));
  await p2.addInitScript(t=>{localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))},trip);
  await p2.goto('http://localhost:8831/');await p2.waitForFunction(()=>document.querySelector('#rail .day.start')&&AUTHOK);
  const w=await box(p2,'#rwrap'),k=await box(p2,'#rKm'),v=await p2.evaluate(()=>$('#ridge').getAttribute('viewBox'));
  chk('Mac ohne Anmeldung: Profil über die ganze Breite (viewBox-Höhe 180)',!(await p2.$('#radph'))&&Math.abs(w.l-k.l)<=1&&w.w===1224&&/ 180$/.test(v),[w,v]);await c.close()}
 /* ---- iPhone: unverändert ---- */
 pg=await mk(390,844);await toPack(pg);
 {const f=await box(pg,'#radph'),c=await box(pg,'#rail .day.pack'),r=await box(pg,'#rwrap'),v=await pg.evaluate(()=>$('#ridge').getAttribute('viewBox'));
  chk('iPhone: Profil wie bisher (viewBox-Höhe 250)',/ 250$/.test(v),v);
  chk('iPhone: Foto wie bisher mittig über der Karte, so breit wie sie',Math.abs(f.l-c.l)<=1&&Math.abs(f.w-c.w)<=1&&Math.abs(c.l-(390-c.r))<=2,[f,c]);
  chk('iPhone: Profil 354 × 89 wie in 8.56',r.w===354&&r.h===89,r);
  chk('iPhone: Kartenleiste wie bisher (ganze Breite, ab 0)',(await box(pg,'#rail')).l===0&&(await box(pg,'#rail')).w===390)}
 await pg.context().close();
 chk('Keine Skriptfehler',errs.length===0,errs);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 await b.close();srv.close();console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);process.exit(bad?1:0)});
