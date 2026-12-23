/* Radpack-Test: radfoto – Aufruf: node tests/radfoto.test.js (Playwright + Chromium nötig)
   Foto des eigenen Rads (8.29): bei aktiver Packliste an der Stelle des Grats, Antippen → hochladen (verkleinert, ohne Metadaten),
   8.31: vor dem Hochladen Ausschnitt 16:9 wählen (ziehen, zoomen), Kartenleiste springt nicht.
   Antippen des Fotos → ändern/entfernen, neues Gerät lädt es aus der Cloud, nur der eigene Pfad, Abmelden, Fehler, Sicherheit. */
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
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8796,async()=>{
 const b=await chromium.launch();const errs=[];
 const mk=async(sess,ls,extra)=>{const pg=await (await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
  await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__stor',stor);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(([l,s,t,x])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);if(s)localStorage.setItem('fake-sb-session',JSON.stringify({user:l}));if(t)localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}));if(x)for(const k in x)localStorage.setItem(k,x[k])}},[me,sess,ls,extra||null]);
  await pg.goto('http://localhost:8796/');return pg};
 const toPack=pg=>pg.waitForFunction(()=>Date.now()>LOCK).then(()=>pg.evaluate(()=>{$('#rail').scrollLeft=0})).then(()=>pg.waitForFunction(()=>{const r=$('#rail');if(r.scrollLeft>0)r.scrollTo({left:0,behavior:'instant'});return PON&&$('#tour').classList.contains('pon')},null,{polling:200}));
 const crop=pg=>pg.waitForSelector('#cropF canvas').then(()=>pg.click('#mAsk [data-act="rad-crop"]'));
 const railTop=pg=>pg.evaluate(()=>Math.round($('#rail').getBoundingClientRect().top+scrollY));
 const vis=(pg,sel)=>pg.evaluate(s=>{const e=document.querySelector(s);return !!e&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getBoundingClientRect().height>0},sel);
 /* großes Testbild mit Rauschen, damit die Verkleinerung greift */
 const bigPng=async pg=>Buffer.from(await pg.evaluate(()=>{const c=document.createElement('canvas');c.width=3000;c.height=2000;const x=c.getContext('2d');for(let i=0;i<400;i++){x.fillStyle=`hsl(${i*37%360},70%,50%)`;x.fillRect(Math.random()*3000,Math.random()*2000,300,200)}return c.toDataURL('image/png').split(',')[1]}),'base64');
 try{
 /* ---- ohne Anmeldung: kein Foto-Platz ---- */
 let pg=await mk(false,trip);await pg.waitForFunction(()=>document.querySelector('#rail .day.start')&&AUTHOK);
 chk('Ohne Anmeldung: kein Platz fürs Radfoto',!(await pg.$('#radph')));await pg.context().close();

 /* ---- angemeldet, noch kein Foto ---- */
 pg=await mk(true,null);await pg.waitForFunction(()=>document.querySelector('#rail .day.pack')&&document.querySelector('#rail .day.start'));
 chk('Startkarte aktiv: Grat sichtbar, kein Foto-Platz',await vis(pg,'#rwrap')&&!(await vis(pg,'#radph')));
 await toPack(pg);
 {const hw=await pg.evaluate(()=>[$('#radph .radadd').getBoundingClientRect().width,$('#rail .day.pack').offsetWidth,$('#tour').style.cssText]);chk('Hinweis zum Hinzufügen ebenso breit wie die Karte',Math.abs(hw[0]-hw[1])<=1,hw)}
 {const a=await railTop(pg);await pg.evaluate(()=>railEnd(false));await pg.waitForFunction(()=>!PON);const s0=await railTop(pg);await pg.evaluate(()=>setSel(0));const e0=await railTop(pg);await toPack(pg);
  chk('Ohne Foto: Kartenleiste bei Packliste, Start und Etappe auf gleicher Höhe (8.31)',a===s0&&s0===e0,[a,s0,e0])}
 chk('Packliste aktiv: Grat weg, an seiner Stelle „Foto von deinem Rad hinzufügen“',!(await vis(pg,'#rwrap'))&&await vis(pg,'#radph .radadd')&&/Foto von deinem Rad hinzufügen/.test(await pg.textContent('#radph')));
 chk('Ohne Foto in der Cloud: nur der eigene Pfad wurde angefragt',db.paths.length>0&&db.paths.every(p=>p==='u1/rad.jpg'),db.paths);

 /* Hochladen durch Antippen an Ort und Stelle */
 const png=await bigPng(pg);const [fc]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#radph .radadd')]);
 chk('Antippen öffnet die Foto-Auswahl (nur Bilder)',(await pg.$eval('#fileRad',e=>e.accept))==='image/*');
 await fc.setFiles({name:'rad.png',mimeType:'image/png',buffer:png});await pg.waitForSelector('#cropF canvas');
 {const fr=await pg.evaluate(()=>{const r=$('#cropF').getBoundingClientRect();return r.width/r.height});chk('Nach der Auswahl: Rahmen „Ausschnitt wählen“ im Format 16:9 (8.31)',/Ausschnitt wählen/.test(await pg.textContent('#mAsk'))&&Math.abs(fr-16/9)<.02,fr)}
 {const r0=await pg.evaluate(()=>cropRect());const b=await pg.locator('#cropF').boundingBox();await pg.mouse.move(b.x+b.width/2,b.y+b.height/2);await pg.mouse.down();await pg.mouse.move(b.x+b.width/2,b.y+b.height/2+40,{steps:4});await pg.mouse.up();const r1=await pg.evaluate(()=>cropRect());
  chk('Ziehen verschiebt den Ausschnitt',r1.y<r0.y-1,[r0,r1]);
  await pg.mouse.move(b.x+b.width/2,b.y+b.height/2);await pg.mouse.down();await pg.mouse.move(b.x+b.width/2+3000,b.y+b.height/2+3000,{steps:3});await pg.mouse.up();const r2=await pg.evaluate(()=>cropRect());
  chk('Ausschnitt bleibt im Foto (nicht über den Rand hinaus)',Math.abs(r2.x)<.5&&Math.abs(r2.y)<.5,r2);
  {const z=await pg.evaluate(()=>{const f=$('#cropF'),r=f.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,ev=(t,id,x)=>f.dispatchEvent(new PointerEvent(t,{pointerId:id,clientX:x,clientY:cy,bubbles:true,cancelable:true}));
   ev('pointerdown',11,cx-20);ev('pointerdown',12,cx+20);ev('pointermove',12,cx+60);ev('pointerup',11,cx-20);ev('pointerup',12,cx+60);const z=CROP.z;cropZoom(1);return z});chk('Zwei Finger auseinander: zoomt hinein',z>1.5,z)}
  await pg.fill('#cropZ','2');const r3=await pg.evaluate(()=>cropRect());chk('Zoom-Regler vergrößert (Ausschnitt halb so breit)',Math.abs(r3.w-r1.w/2)<2,[r1.w,r3.w])}
 await pg.click('#mAsk [data-act="rad-crop-x"]');chk('Abbrechen im Ausschnitt: nichts hochgeladen, Hinweis bleibt',!(await pg.$('#mAsk'))&&!db.files['u1/rad.jpg']&&await vis(pg,'#radph .radadd'));
 const [fcb]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#radph .radadd')]);await fcb.setFiles({name:'rad.png',mimeType:'image/png',buffer:png});await crop(pg);
 await pg.waitForSelector('#radph .radimg img');
 const shd=await pg.evaluate(()=>[getComputedStyle(document.querySelector('#radph .radimg')).boxShadow,getComputedStyle(document.querySelector('#rail .day')).boxShadow]);
 chk('8.63: Foto hat denselben Schatten wie die Karten',shd[0]!=='none'&&shd[1].startsWith(shd[0]),shd);
 const f=db.files['u1/rad.jpg'];const raw=f&&Buffer.from(f.d,'base64');
 chk('Foto im Speicher unter <Nutzer-ID>/rad.jpg als JPEG',!!f&&f.ct==='image/jpeg'&&raw[0]===0xFF&&raw[1]===0xD8,f&&f.ct);
 chk('Foto verkleinert (unter 500 KB, statt '+Math.round(png.length/1024)+' KB)',raw.length<500000&&raw.length<png.length,raw&&raw.length);
 const dim=await pg.evaluate(()=>{const i=$('#radph img');return [i.naturalWidth,i.naturalHeight]});chk('Gespeichert wird der Ausschnitt: 1200 × 675 px (16:9)',dim[0]===1200&&dim[1]===675,dim);
 chk('Keine Metadaten (kein Exif-Block) im gespeicherten Foto',!raw.includes(Buffer.from('Exif')));
 chk('Kopie auf dem Gerät gespeichert',await pg.evaluate(()=>{const r=JSON.parse(localStorage.getItem(LS+'-rad'));return r.u==='u1'&&/^data:image\/jpeg;base64,/.test(r.d)}));
 const wd=await pg.evaluate(()=>{const r=$('#radph img').getBoundingClientRect(),c=$('#rail .day.pack').getBoundingClientRect();return [Math.round(r.width),Math.round(c.width),Math.round(r.left),Math.round(c.left),Math.round(r.height)]});
 chk('Foto so breit wie die Packlistenkarte darunter, bündig (8.30)',Math.abs(wd[0]-wd[1])<=1&&Math.abs(wd[2]-wd[3])<=1&&wd[4]>100,wd);
 chk('Packlistenkarte steht mittig (8.53)',await pg.evaluate(()=>{const c=$('#rail .day.pack').getBoundingClientRect();return Math.abs(c.left-(innerWidth-c.right))<=2&&c.left>30}));
 const wp=await pg.evaluate(async()=>{const c=$('#rail .day.pack');c.style.flexBasis='70%';dispatchEvent(new Event('resize'));await new Promise(r=>requestAnimationFrame(r));const w=[Math.round($('#radph img').getBoundingClientRect().width),Math.round(c.getBoundingClientRect().width)];c.style.flexBasis='';dispatchEvent(new Event('resize'));return w});
 {const a=await railTop(pg);await pg.evaluate(()=>railEnd(false));await pg.waitForFunction(()=>!PON);await pg.evaluate(()=>setSel(0));const e0=await railTop(pg);await toPack(pg);chk('Mit Foto: Kartenleiste springt nicht (gleiche Höhe wie bei der Etappe)',a===e0,[a,e0])}
 chk('Ändert sich die Kartenbreite, passt sich das Foto an',Math.abs(wp[0]-wp[1])<=1,wp);
 await pg.evaluate(()=>railEnd(false));await pg.waitForFunction(()=>!PON&&+getComputedStyle($('#tour')).getPropertyValue('--pf')===0);chk('Zurück zur Startkarte: Grat wieder da, Foto ausgeblendet',await vis(pg,'#rwrap')&&!(await vis(pg,'#radph')));
 await toPack(pg);chk('Wieder zur Packliste: Foto erscheint ohne neues Laden',await vis(pg,'#radph .radimg img'));

 /* Antippen des Fotos: ändern / entfernen */
 await pg.click('#radph .radimg');await pg.waitForSelector('#mAsk');
 const mt=await pg.$$eval('#mAsk .btn',x=>x.map(b=>b.textContent));chk('Antippen des Fotos: Auswahl Ändern / Entfernen / Abbrechen',JSON.stringify(mt)==='["Foto ändern","Foto entfernen","Abbrechen"]',mt);
 await pg.click('#mAsk [data-v="back"]');chk('Abbrechen ändert nichts',!(await pg.$('#mAsk'))&&!!db.files['u1/rad.jpg']);
 const d0=db.files['u1/rad.jpg'].d;await pg.click('#radph .radimg');await pg.waitForSelector('#mAsk');
 const [fc2]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#mAsk [data-act="rad-new"]')]);
 const small=Buffer.from(await pg.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=300;const x=c.getContext('2d');x.fillStyle='#85c5d8';x.fillRect(0,0,400,300);return c.toDataURL('image/png').split(',')[1]}),'base64');
 await fc2.setFiles({name:'neu.png',mimeType:'image/png',buffer:small});await crop(pg);await pg.waitForFunction(()=>$('#radph img')&&$('#radph img').naturalWidth===400);
 chk('Foto ändern ersetzt das alte (kleines Foto bleibt in Originalgröße)',db.files['u1/rad.jpg'].d!==d0&&Object.keys(db.files).length===1);

 /* neues Gerät: Foto kommt aus der Cloud */
 const pg2=await mk(true,null);await pg2.waitForFunction(()=>RAD&&RAD.u==='u1');await toPack(pg2);
 chk('Neues Gerät: Foto wird aus der Cloud geladen',await vis(pg2,'#radph .radimg img'));await pg2.context().close();

 /* entfernen */
 await pg.click('#radph .radimg');await pg.waitForSelector('#mAsk');await pg.click('#mAsk [data-act="rad-del"]');await pg.waitForSelector('#radph .radadd');
 chk('Foto entfernen: aus dem Speicher und vom Gerät, Hinweis wieder da',!db.files['u1/rad.jpg']&&await pg.evaluate(()=>!localStorage.getItem(LS+'-rad')));

 /* Fehler beim Hochladen */
 db.fail=true;const [fc3]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#radph .radadd')]);await fc3.setFiles({name:'x.png',mimeType:'image/png',buffer:small});await crop(pg);
 await pg.waitForFunction(()=>/nicht gespeichert/.test($('#toast').textContent));chk('Fehler beim Hochladen: Meldung, kein Foto übernommen',!(await pg.$('#radph .radimg'))&&await vis(pg,'#radph .radadd'));db.fail=false;
 const [fc4]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#radph .radadd')]);await fc4.setFiles({name:'kaputt.jpg',mimeType:'image/jpeg',buffer:Buffer.from('kein Bild')});
 await pg.waitForFunction(()=>/ließ sich nicht öffnen/.test($('#toast').textContent));chk('Kaputte Datei: verständliche Meldung',true);
 const [fc5]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#radph .radadd')]);await fc5.setFiles({name:'a.txt',mimeType:'text/plain',buffer:Buffer.from('x')});
 await pg.waitForFunction(()=>/Bitte ein Foto/.test($('#toast').textContent));chk('Keine Bilddatei: abgelehnt',!db.files['u1/rad.jpg']);
 chk('Alle Speicherzugriffe nur auf den eigenen Pfad',db.paths.every(p=>p==='u1/rad.jpg'),[...new Set(db.paths)]);

 /* Abmelden entfernt das Foto vom Gerät */
 const [fc6]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#radph .radadd')]);await fc6.setFiles({name:'neu.png',mimeType:'image/png',buffer:small});await crop(pg);await pg.waitForSelector('#radph .radimg');
 await pg.evaluate(()=>cloudLogout());await pg.waitForFunction(()=>!USER);
 chk('Abmelden entfernt das Foto vom Gerät',await pg.evaluate(()=>!localStorage.getItem(LS+'-rad')&&!RAD&&!$('#radph')));
 await pg.context().close();

 /* Speicher fehlt (Skript noch nicht ausgeführt): App läuft, Hinweis bleibt */
 db.bucket=false;const pg3=await mk(true,null);await pg3.waitForFunction(()=>RADPULLED==='u1');await toPack(pg3);
 chk('Ohne Speicher in Supabase: kein Fehler, Hinweis zum Hinzufügen',await vis(pg3,'#radph .radadd'));await pg3.context().close();db.bucket=true;

 /* Sicherheit: manipulierte Gerätekopie wird nicht angezeigt */
 db.files={};const pg4=await mk(true,null,{'bikepacking-planer-v2-rad':JSON.stringify({u:'u1',d:'javascript:alert(1)'})});await pg4.waitForFunction(()=>RADPULLED==='u1');
 chk('Manipulierte Gerätekopie (kein Bild) wird verworfen',await pg4.evaluate(()=>!radMine()));
 const pg5=await mk(true,null,{'bikepacking-planer-v2-rad':JSON.stringify({u:'u1',d:'data:image/jpeg;base64,AAAA" onerror="window.__x=1'})});await pg5.waitForFunction(()=>RADPULLED==='u1');
 chk('Gerätekopie mit eingeschleustem HTML wird verworfen',await pg5.evaluate(()=>!radMine()&&!window.__x));
 const pg6=await mk(true,null,{'bikepacking-planer-v2-rad':JSON.stringify({u:'u9',d:'data:image/jpeg;base64,AAAA'})});await pg6.waitForFunction(()=>RADPULLED==='u1');
 chk('Foto einer anderen Person auf dem Gerät wird nicht gezeigt',await pg6.evaluate(()=>!radMine()));

 chk('Keine Skriptfehler',errs.length===0,errs);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
