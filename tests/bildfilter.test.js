/* Radpack-Test: bildfilter – Aufruf: node tests/bildfilter.test.js (Playwright + Chromium nötig)
   8.33: Im Blatt „Ausschnitt wählen“ Filterreihe Original / Vintage / Schwarzweiß / Warm / Kalt mit Vorschaubildern.
   8.34: Zoom-Regler nur mit Maus/Trackpad, am Handy ausgeblendet (zwei Finger reichen), kein Hinweistext; Mausrad/Trackpad zoomt sanft.
   Gerechnet per Pixel (ctx.filter fehlt in Safari am iPhone), fest ins gespeicherte Bild eingerechnet, kein zweites Bild. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'anna@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const trip={id:'r1',name:'Radtour',start:iso(20),persons:2,days:[{id:'d0',type:'ride',from:'A',to:'B',km:50},{id:'d1',type:'ride',from:'B',to:'C',km:40}]};
const db={trip:JSON.parse(JSON.stringify(trip)),ver:1,files:{},paths:[],bucket:true,fail:false};
const handler=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:'r1',data:db.trip,version:db.ver,owner:'u1'}]);
 if(q.table==='trips'&&q.op==='update'){db.trip=q.payload.data;db.ver++;return out([{version:db.ver}])}
 if(q.table==='trip_members')return out([]);
 if(q.table==='profiles'&&q.op==='select')return out([{id:'u1',email:me.email,fig:null,nick:'Speiche',pack:null}]);
 return out(null)};
/* Regeln wie im Speicher „rad“: nur der Ordner mit der eigenen Nutzer-ID */
const stor=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e}),own=p=>q.user&&String(p).split('/')[0]===q.user.id;
 if(!db.bucket||q.b!=='rad')return out(null,{message:'Bucket not found',statusCode:'404'});
 if(q.op==='upload'){db.paths.push(q.p);if(db.fail)return out(null,{message:'Internal error',statusCode:'500'});if(!own(q.p))return out(null,{message:'new row violates row-level security policy',statusCode:'403'});
  if(db.files[q.p]&&!q.upsert)return out(null,{message:'The resource already exists',statusCode:'409'});db.files[q.p]={d:q.d,ct:q.ct};return out({path:q.p})}
 if(q.op==='download'){db.paths.push(q.p);const f=own(q.p)&&db.files[q.p];return f?out(f):out(null,{message:'Object not found',statusCode:'404'})}
 if(q.op==='remove'){q.ps.forEach(p=>{db.paths.push(p);if(own(p))delete db.files[p]});return out([])}
 return out(null,{message:'?'})};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8797,async()=>{
 const b=await chromium.launch();const errs=[];
 const mk=async(sess,ls,extra,co)=>{const pg=await (await b.newContext({viewport:{width:390,height:844},...(co||{})})).newPage();pg.on('pageerror',e=>errs.push(e.message));
  await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__stor',stor);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(([l,s,t,x])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);if(s)localStorage.setItem('fake-sb-session',JSON.stringify({user:l}));if(t)localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}));if(x)for(const k in x)localStorage.setItem(k,x[k])}},[me,sess,ls,extra||null]);
  await pg.goto('http://localhost:8797/');return pg};
 const toPack=pg=>pg.waitForFunction(()=>Date.now()>LOCK).then(()=>pg.evaluate(()=>{$('#rail').scrollLeft=0})).then(()=>pg.waitForFunction(()=>{const r=$('#rail');if(r.scrollLeft>0)r.scrollTo({left:0,behavior:'instant'});return PON&&$('#tour').classList.contains('pon')},null,{polling:200}));
 /* farbiges Testbild: linke Hälfte rot, rechte Hälfte blau, oben/unten gleich */
 const colPng=async pg=>Buffer.from(await pg.evaluate(()=>{const c=document.createElement('canvas');c.width=1600;c.height=900;const x=c.getContext('2d');x.fillStyle='#d23c28';x.fillRect(0,0,800,900);x.fillStyle='#2850c8';x.fillRect(800,0,800,900);return c.toDataURL('image/png').split(',')[1]}),'base64');
 /* mittleres Pixel links/rechts des gespeicherten Bilds */
 const px=pg=>pg.evaluate(async()=>{const i=$('#radph img');await i.decode();const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);const a=x.getImageData(300,337,1,1).data,b=x.getImageData(900,337,1,1).data;return {l:[...a].slice(0,3),r:[...b].slice(0,3),w:c.width,h:c.height}});
 const pick=async(pg,png)=>{const [fc]=await Promise.all([pg.waitForEvent('filechooser'),pg.evaluate(()=>{const a=$('#radph .radadd');if(a)a.click();else{radMenu();$('#mAsk [data-act="rad-new"]').click()}})]);await fc.setFiles({name:'rad.png',mimeType:'image/png',buffer:png});await pg.waitForSelector('#cropF canvas')};
 try{
 const pg=await mk(true,null);await pg.waitForFunction(()=>document.querySelector('#rail .day.pack')&&document.querySelector('#rail .day.start'));await toPack(pg);
 const png=await colPng(pg);
 await pick(pg,png);
 {const t=await pg.$$eval('#mAsk .radfx button',bs=>bs.map(b=>[b.textContent,b.getAttribute('aria-pressed'),!!b.querySelector('canvas')]));
  chk('Filterreihe: Original, Vintage, Schwarzweiß, Warm, Kalt mit Vorschaubild',JSON.stringify(t.map(x=>x[0]))===JSON.stringify(['Original','Vintage','Schwarzweiß','Warm','Kalt'])&&t.every(x=>x[2]),t);
  chk('Original ist vorausgewählt',t[0][1]==='true'&&t.slice(1).every(x=>x[1]==='false'),t)}
 {const r=await pg.evaluate(()=>{const b=[...document.querySelectorAll('#mAsk .radfx button')],f=$('#cropF').getBoundingClientRect();return [Math.round(b[0].getBoundingClientRect().top),Math.round(b[4].getBoundingClientRect().top),Math.round(b[4].getBoundingClientRect().right),Math.round($('#mAsk .askb').getBoundingClientRect().right)]});
  chk('Alle fünf in einer Reihe, ohne Wischen sichtbar (iPhone-Breite)',r[0]===r[1]&&r[2]<=r[3],r)}
 {const sw=await pg.evaluate(()=>{const c=document.querySelectorAll('#mAsk .radfx canvas')[2],d=c.getContext('2d').getImageData(10,36,1,1).data;return [...d].slice(0,3)});chk('Vorschaubild Schwarzweiß ist grau',Math.max(...sw)-Math.min(...sw)<=2,sw)}
 await pg.click('#mAsk .radfx button[data-fx="sw"]');
 {const s=await pg.evaluate(()=>{const c=$('#cropF canvas'),d=c.getContext('2d').getImageData(100,450,1,1).data;return {p:[...d].slice(0,3),sel:$('#mAsk .radfx button[data-fx="sw"]').getAttribute('aria-pressed'),f:CROP.f,orig:CROP.c0.getContext('2d').getImageData(100,450,1,1).data[0]}});
  chk('Antippen zeigt das Foto im Rahmen sofort mit Filter, Auswahl markiert',Math.max(...s.p)-Math.min(...s.p)<=2&&s.sel==='true'&&s.f==='sw',s);
  chk('Originalbild bleibt im Speicher unverändert (zurück auf Original möglich)',s.orig>180,s.orig)}
 await pg.click('#mAsk .radfx button[data-fx=""]');chk('Zurück auf Original zeigt wieder Farbe',await pg.evaluate(()=>{const d=$('#cropF canvas').getContext('2d').getImageData(100,450,1,1).data;return d[0]-d[2]>100&&CROP.f===''}));
 await pg.click('#mAsk .radfx button[data-fx="sw"]');
 {const r=await pg.evaluate(()=>cropRect());await pg.click('#mAsk [data-act="rad-crop"]');await pg.waitForSelector('#radph .radimg img');const p=await px(pg);
  chk('Gespeichertes Bild ist schwarzweiß, weiterhin 1200 × 675',Math.max(...p.l)-Math.min(...p.l)<=6&&Math.max(...p.r)-Math.min(...p.r)<=6&&p.w===1200&&p.h===675,p);
  chk('Nur ein Bild im Speicher, unter 480 KB',Object.keys(db.files).length===1&&Buffer.from(db.files['u1/rad.jpg'].d,'base64').length<480000,Object.keys(db.files))}
 /* Warm / Kalt / Vintage: Farbrichtung stimmt */
 const run=async k=>{await pick(pg,png);await pg.click(`#mAsk .radfx button[data-fx="${k}"]`);await pg.evaluate(()=>{$('#radph img')&&($('#radph img').dataset.old=1)});await pg.click('#mAsk [data-act="rad-crop"]');await pg.waitForFunction(()=>!RADBUSY&&$('#radph .radimg img')&&!$('#radph img').dataset.old);return px(pg)};
 const W=await run('warm'),K=await run('kalt'),V=await run('vin'),O=await run('');
 chk('Warm: rot kräftiger, blau schwächer als Original',W.l[0]>=O.l[0]&&W.r[2]<O.r[2]-10,{W,O});
 chk('Kalt: blau kräftiger, rot schwächer als Original',K.l[0]<O.l[0]-10&&K.r[2]>=O.r[2],{K,O});
 chk('Vintage: blasser/bräunlich (blau nicht mehr vorherrschend)',V.r[2]-V.r[0]<O.r[2]-O.r[0]-60,{V,O});
 chk('Original: Farben bleiben (rot links, blau rechts)',O.l[0]-O.l[2]>120&&O.r[2]-O.r[0]>120,O);
 /* Abbrechen mit gewähltem Filter: nichts geändert */
 const before=db.files['u1/rad.jpg'].d;await pick(pg,png);await pg.click('#mAsk .radfx button[data-fx="kalt"]');await pg.click('#mAsk [data-act="rad-crop-x"]');
 chk('Abbrechen mit Filter: gespeichertes Foto unverändert',!(await pg.$('#mAsk'))&&db.files['u1/rad.jpg'].d===before);
 /* Pixel-Weg ohne ctx.filter */
 /* 8.34: Regler und Hinweis je Gerät, Mausrad zoomt */
 await pick(pg,png);
 {const v=await pg.evaluate(()=>[getComputedStyle($('#cropZ')).display,!!$('#mAsk .crophint'),$('#mAsk .askb').innerText]);chk('Mit Maus: Zoom-Regler sichtbar, kein Hinweistext',v[0]!=='none'&&!v[1]&&!/zoomen|Verschieben/i.test(v[2]),v)}
 {const fr=await pg.$('#cropF'),bx=await fr.boundingBox();await pg.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);await pg.mouse.wheel(0,-100);await pg.waitForFunction(()=>CROP&&CROP.z>1);const z1=await pg.evaluate(()=>CROP.z);
  chk('Mausrad zoomt hinein, ein Raster etwa 10 %',z1>1.05&&z1<1.2,z1);
  await pg.evaluate(()=>{const f=$('#cropF'),r=f.getBoundingClientRect();for(let i=0;i<5;i++)f.dispatchEvent(new WheelEvent('wheel',{deltaY:-4,ctrlKey:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}))});
  const z2=await pg.evaluate(()=>CROP.z);chk('Trackpad-Zusammenziehen (Strg+Rad, kleine Schritte) zoomt sanft weiter',z2>z1&&z2<z1*1.4,[z1,z2])}
 await pg.click('#mAsk [data-act="rad-crop-x"]');
 {const pt=await mk(true,null,null,{hasTouch:true,isMobile:true,deviceScaleFactor:3});await pt.waitForFunction(()=>document.querySelector('#rail .day.pack'));await toPack(pt);
  const [fc]=await Promise.all([pt.waitForEvent('filechooser'),pt.evaluate(()=>{const a=$('#radph .radadd');if(a)a.click();else{radMenu();$('#mAsk [data-act="rad-new"]').click()}})]);await fc.setFiles({name:'rad.png',mimeType:'image/png',buffer:png});await pt.waitForSelector('#cropF canvas');
  const v=await pt.evaluate(()=>[getComputedStyle($('#cropZ')).display,$('#mAsk .askb').innerText]);
  chk('Am Handy (Touch): kein Zoom-Regler, kein Hinweistext',v[0]==='none'&&!/zoomen|Verschieben/i.test(v[1]),v);
  await pt.screenshot({path:'/tmp/v834-handy.png'});await pt.context().close()}
 chk('Kein ctx.filter genutzt (läuft auch in Safari am iPhone)',!/\.filter\s*=/.test(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/function radFx[\s\S]*?\n\/\* Vorschaubild/)[0]));
 chk('Keine Skriptfehler',errs.length===0,errs);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
