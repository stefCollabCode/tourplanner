/* Radpack-Test: startbild (8.38) – Logo beim Öffnen, blendet in den ersten Bildschirm über; iOS-Startbilder. Aufruf: node tests/startbild.test.js */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');const seed=require('./lib/seed.js');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8797,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const mk=async(o={})=>{const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,...o});const pg=await c.newPage();await pg.route(/nominatim|komoot|amazonaws|supabase\.co/,rt=>rt.abort());return pg};
 // Mit Reise auf dem Gerät
 let pg=await mk();await pg.goto('http://localhost:8797/');await pg.evaluate(s=>localStorage.setItem('bikepacking-planer-v2',JSON.stringify(s)),seed);
 await pg.reload({waitUntil:'commit'});await pg.waitForSelector('#spl');
 const st=await pg.evaluate(()=>{const o=document.getElementById('spl'),i=o.querySelector('.si').getBoundingClientRect(),r=o.getBoundingClientRect(),cs=getComputedStyle(o);return {cx:i.left+i.width/2,cy:i.top+i.height/2,w:i.width,full:r.width===innerWidth&&r.height===innerHeight,z:+cs.zIndex,txt:o.textContent,bg:cs.backgroundColor,paper:getComputedStyle(document.body).backgroundColor}});
 chk('Startbild beim Öffnen: ganzer Bildschirm, über allem',st.full&&st.z>=1000,st);
 chk('Symbol genau in der Mitte (wie iOS-Startbild), 96 px',Math.abs(st.cx-195)<1&&Math.abs(st.cy-422)<1&&st.w===96,st);
 chk('8.42: Symbol steckt direkt im HTML (kein Bild aus dem Netz, springt nicht nach)',await pg.$eval('#spl',o=>!o.querySelector('img')&&!!o.querySelector('.si svg rect')));
 chk('Schriftzug „Radpack“',st.txt.trim()==='Radpack');
 chk('Hintergrund = Papierfarbe der App',st.bg===st.paper,st);
 await pg.waitForSelector('.day.start');chk('Startkarte steht schon darunter, solange das Logo noch da ist',await pg.$('#spl:not(.out)')!==null||await pg.$('#spl')===null);
 const t1=Date.now();await pg.waitForFunction(()=>!document.getElementById('spl'),null,{timeout:7000});
 const left=await pg.evaluate(()=>performance.now());chk('Logo verschwindet von selbst, spätestens nach etwa 5 s',left<5500,left);
 chk('danach die Startkarte, antippbar',await pg.isVisible('.day.start')&&await pg.evaluate(()=>{const e=document.querySelector('.day.start').getBoundingClientRect();return !!document.elementFromPoint(e.left+e.width/2,e.top+20)?.closest('.day.start')}));
 // Überblendung (nicht hartes Verschwinden)
 await pg.reload({waitUntil:'commit'});await pg.waitForSelector('#spl.out',{timeout:7000});const tout=await pg.evaluate(()=>performance.now());chk('Logo steht mindestens 1,6 s',tout>=1600,tout);
 const mid=await pg.evaluate(()=>{const o=document.getElementById('spl');return {op:+getComputedStyle(o).opacity,tr:getComputedStyle(o).transitionDuration,pe:getComputedStyle(o).pointerEvents}});
 chk('blendet über (Übergang 0,8 s) und lässt Tippen durch',mid.tr==='0.8s'&&mid.pe==='none',mid);
 // Antippen beendet es sofort
 await pg.reload({waitUntil:'commit'});await pg.waitForSelector('#spl');await pg.dispatchEvent('#spl','pointerdown');
 chk('Antippen blendet sofort aus',await pg.$eval('#spl',o=>o.classList.contains('out')).catch(()=>true));
 // 8.40: Schriftzug erst nach dem Aufbau (vorher ruckelte er am iPhone)
 await pg.context().addInitScript(()=>{window.__go=null;const f=()=>{const o=document.getElementById('spl');if(o&&o.classList.contains('go')){__go={app:document.getElementById('app').children.length,op:+getComputedStyle(o.querySelector('b')).opacity};return}if(!__go)requestAnimationFrame(f)};requestAnimationFrame(f)});
 await pg.reload({waitUntil:'commit'});await pg.waitForFunction(()=>window.__go,null,{timeout:7000});const go=await pg.evaluate(()=>__go);
 chk('Schriftzug startet erst, wenn die App aufgebaut ist (vorher unsichtbar)',go.app>0&&go.op<0.9,go);
 await pg.waitForFunction(()=>{const b=document.querySelector('#spl b');return b&&+getComputedStyle(b).opacity===1},null,{timeout:7000}).catch(()=>{});
 chk('… und ist danach ganz zu sehen, bevor ausgeblendet wird',await pg.evaluate(()=>{const o=document.getElementById('spl');return !o||o.classList.contains('out')||+getComputedStyle(o.querySelector('b')).opacity===1}));
 chk('8.41: Schriftzug blendet weich in 1,2 s ein',await pg.$eval('#spl b',b=>getComputedStyle(b).transitionDuration.startsWith('1.2s')).catch(()=>false));
 chk('eigene Ebenen (will-change)',await pg.evaluate(()=>{const o=document.getElementById('spl');return !o||(getComputedStyle(o).willChange==='opacity'&&/opacity/.test(getComputedStyle(o.querySelector('b')).willChange))}));
 // 8.44: iOS ändert beim Öffnen anfangs die Höhe – Symbol erst zeigen, wenn sie feststeht
 await pg.context().addInitScript(()=>{const t0=performance.now();Object.defineProperty(window,'innerHeight',{configurable:true,get:()=>performance.now()-t0<400?844+Math.round(performance.now()):844});window.__on=null;const f=()=>{const o=document.getElementById('spl');if(o&&window.__on0===undefined)window.__on0=getComputedStyle(o.querySelector('.si')).clipPath==='none'?1:0;if(o&&o.classList.contains('on')){__on=performance.now()-t0;return}requestAnimationFrame(f)};requestAnimationFrame(f)});
 await pg.reload({waitUntil:'commit'});await pg.waitForFunction(()=>window.__on!=null,null,{timeout:7000});
 const on=await pg.evaluate(()=>({t:__on,op0:__on0}));chk('Symbol erst sichtbar, wenn die Höhe 3 Bilder lang gleich bleibt',on.t>=400&&on.op0===0,on);
 await pg.waitForFunction(()=>{const o=document.getElementById('spl');return !o||(getComputedStyle(o.querySelector('.si')).clipPath==='none'&&+getComputedStyle(o.querySelector('.si')).opacity===1)},null,{timeout:7000});chk('… dann ganz zu sehen (ohne Statusleisten-Abstand mit sanftem Einblenden)',await pg.evaluate(()=>{const o=document.getElementById('spl');return !o||o.classList.contains('fade')}));
 // 8.46: In der iPhone-App, wenn die Seite unter der Statusleiste beginnt: Symbol auf die Bildschirmmitte (dort liegt das Symbol von iOS)
 await pg.context().addInitScript(()=>{if(!/sa=1/.test(location.search))return;const mm=matchMedia.bind(window);window.matchMedia=q=>/standalone/.test(q)?{matches:true,addEventListener(){},addListener(){}}:mm(q);Object.defineProperty(screen,'height',{get:()=>906})});
 await pg.goto('http://localhost:8797/?sa=1',{waitUntil:'commit'});await pg.waitForSelector('#spl.on',{timeout:7000});
 const sy=await pg.$eval('#spl',o=>({sy:o.style.getPropertyValue('--sy'),c:(()=>{const r=o.querySelector('.si').getBoundingClientRect();return r.top+r.height/2})()}));
 chk('iPhone-App unter der Statusleiste: Symbol 30 pt höher, genau auf der Bildschirmmitte',sy.sy==='391px'&&Math.abs(sy.c-391)<1,sy);
 // 8.50: Lage gemerkt → beim nächsten Öffnen steht das Symbol schon im ersten Bild (ohne Einblenden), deckungsgleich mit dem iOS-Symbol
 const mem=await pg.evaluate(()=>({...JSON.parse(localStorage.getItem('bikepacking-planer-v2-spl')||'{}'),sw:screen.width}));chk('8.50: App merkt sich die Lage des Symbols',mem.sy===391&&mem.h===906&&mem.w===mem.sw,mem);
 await pg.context().addInitScript(()=>{document.addEventListener('DOMContentLoaded',()=>{const o=document.getElementById('spl');window.__pre=o&&{c:o.className,sy:o.style.getPropertyValue('--sy'),clip:getComputedStyle(o.querySelector('.si')).clipPath,top:o.querySelector('.si').getBoundingClientRect().top+48}})});
 await pg.goto('http://localhost:8797/?sa=1',{waitUntil:'commit'});await pg.waitForFunction(()=>window.__pre!==undefined,null,{timeout:7000});
 const pre=await pg.evaluate(()=>window.__pre);chk('… Symbol schon beim Laden sichtbar an der gemerkten Stelle',pre&&/\bon\b/.test(pre.c)&&/\bpre\b/.test(pre.c)&&pre.clip==='none'&&pre.sy==='391px'&&Math.abs(pre.top-391)<1,pre);
 await pg.waitForSelector('#spl.go',{timeout:7000});chk('… und wird nicht noch einmal eingeblendet',await pg.$eval('#spl',o=>!o.classList.contains('fade')&&o.style.getPropertyValue('--sy')==='391px'));
 await pg.evaluate(()=>localStorage.setItem('bikepacking-planer-v2-spl',JSON.stringify({w:1,h:906,sy:391})));await pg.goto('http://localhost:8797/?sa=1',{waitUntil:'commit'});await pg.waitForFunction(()=>window.__pre!==undefined,null,{timeout:7000});
 chk('… gemerkte Lage eines anderen Bildschirms wird nicht benutzt',await pg.evaluate(()=>!/\bpre\b/.test(window.__pre.c)));
 await pg.evaluate(()=>localStorage.setItem('bikepacking-planer-v2-spl',JSON.stringify({w:screen.width,h:screen.height,sy:300})));await pg.goto('http://localhost:8797/',{waitUntil:'commit'});await pg.waitForFunction(()=>window.__pre!==undefined,null,{timeout:7000});
 chk('… und nicht im Browser',await pg.evaluate(()=>!/\bpre\b/.test(window.__pre.c)));
 await pg.goto('http://localhost:8797/',{waitUntil:'commit'});await pg.waitForSelector('#spl.on',{timeout:7000});chk('im Browser bleibt die Mitte der Seite',await pg.$eval('#spl',o=>!o.style.getPropertyValue('--sy')));
 chk('8.46: keine Zeile apple-mobile-web-app-capable mehr',!/name="apple-mobile-web-app-capable"/.test(fs.readFileSync(path.join(root,'index.html'),'utf8')));
 // Startbilder für iOS
 const L=await pg.$$eval('link[rel=apple-touch-startup-image]',a=>a.map(l=>({h:l.getAttribute('href'),m:l.media})));
 chk('iOS-Startbilder für 13 iPhone-Größen, hell und dunkel',L.length===26&&L.filter(l=>/dark/.test(l.m)).length===13,L.length);
 const sz=f=>{const d=fs.readFileSync(path.join(root,f));return [d.readUInt32BE(16),d.readUInt32BE(20)]};
 const wrong=L.filter(l=>{const m=l.m.match(/device-width:(\d+)px\) and \(device-height:(\d+)px\) and \(-webkit-device-pixel-ratio:(\d)/);if(!m||!fs.existsSync(path.join(root,l.h)))return true;const [w,h]=sz(l.h);return w!==m[1]*m[3]||h!==m[2]*m[3]});
 chk('jede Datei vorhanden und exakt in Bildschirmgröße',wrong.length===0,wrong);
 chk('iPhone 13/14 (390×844) und 16 Pro (402×874) dabei',L.some(l=>l.h==='start2/1170x2532.png')&&L.some(l=>l.h==='start2/1206x2622-dunkel.png'));
 // Mitte des Startbilds: Symbol in der Mitte, Rand in Papierfarbe
 const px=await pg.evaluate(async()=>{const i=new Image();i.src='start2/1170x2532.png';await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);const g=(a,b)=>[...x.getImageData(a,b,1,1).data].slice(0,3);return {mid:g(585,1266),edge:g(20,20),off:g(585,1266-260)}});
 chk('8.50: iOS-Startbild mit Symbol genau in der Bildschirmmitte, Rand in Papierfarbe',[px.edge,px.off].every(c=>c.join()==='243,239,230')&&px.mid[1]<140&&px.mid[1]>px.mid[0],px);
 await pg.context().close();
 // Dunkelmodus
 pg=await mk({colorScheme:'dark'});await pg.goto('http://localhost:8797/',{waitUntil:'commit'});await pg.waitForSelector('#spl');
 chk('Dunkelmodus: dunkler Grund',await pg.$eval('#spl',o=>getComputedStyle(o).backgroundColor)==='rgb(18, 23, 20)');
 // Ohne Anmeldung, ohne Reise: Anmeldeseite danach
 await pg.waitForFunction(()=>!document.getElementById('spl'),null,{timeout:7000});chk('ohne Reise: danach die Anmeldeseite',await pg.isVisible('#lpage #aEmail'));
 await pg.context().close();
 // Bewegung reduzieren: schlichtes Ausblenden, kein Zoom
 pg=await mk({reducedMotion:'reduce'});await pg.goto('http://localhost:8797/',{waitUntil:'commit'});await pg.waitForSelector('#spl');
 await pg.waitForSelector('#spl.go');chk('Bewegung reduzieren: Schriftzug sofort ganz sichtbar, ohne Bewegung',await pg.$eval('#spl b',b=>+getComputedStyle(b).opacity===1&&getComputedStyle(b).transform==='none'));
 const rm=await pg.evaluate(()=>{const o=document.getElementById('spl');o.classList.add('out');return {tr:getComputedStyle(o).transitionDuration,img:getComputedStyle(o.querySelector('.si')).transform}});
 chk('Bewegung reduzieren: kurzes Ausblenden ohne Vergrößern',rm.tr==='0.4s'&&rm.img==='none',rm);
 await pg.waitForFunction(()=>!document.getElementById('spl'),null,{timeout:7000});chk('Bewegung reduzieren: verschwindet trotzdem',true);
 // Version
 const v=await pg.evaluate(()=>VERSION),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/planer-([\d.]+)/)[1];chk('Version und Cache passen zusammen',v.includes('Version '+sw),[v,sw]);
 // Ohne Skript (z. B. Fehler beim Laden): Startbild verschwindet trotzdem
 await pg.context().close();pg=await mk({javaScriptEnabled:false});await pg.goto('http://localhost:8797/');const vis=()=>pg.$eval('#spl',o=>getComputedStyle(o).visibility);
 chk('ohne Skript: anfangs da',await vis()==='visible');
 let gone=false;for(let i=0;i<100&&!gone;i++){gone=await vis()==='hidden';if(!gone)await new Promise(r=>setTimeout(r,100))}chk('ohne Skript: nach 6 s weg, Seite frei',gone);
 await b.close();srv.close();console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);process.exit(bad?1:0)});
