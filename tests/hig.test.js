/* Radpack-Test: hig – Aufruf: node tests/hig.test.js (Playwright + Chromium nötig)
   8.36 Apple-Richtlinien: Tippflächen mind. 44 pt, Text mind. 11 pt, Hinweistext mit genug Kontrast, kein sanftes Scrollen bei „Bewegung reduzieren“ */
const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8789,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 try{
 const iso=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE')};
 const t={id:'h1',name:'Probe',start:iso(10),persons:4,rooms:2,notes:'',days:[{id:'a',type:'travel',from:'Daheim',to:'Aheim'},
  {id:'r1',type:'ride',from:'Aheim',to:'Bedorf',km:78,up:1450,dn:1200,min:330,country:'Österreich',acc:{name:'H1',status:'gebucht'}},
  {id:'r2',type:'ride',from:'Bedorf',to:'Cestadt',km:72,up:1600,dn:1100,min:320,country:'Italien',acc:{status:'offen'}},{id:'z',type:'travel',from:'Cestadt',to:'Daheim'}]};
 const ctx=await b.newContext({...devices['iPhone 13'],reducedMotion:'reduce'});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.route(/amazonaws|nominatim|komoot|supabase\.co|tile|openstreetmap|arcgis/,rt=>rt.abort());
 await pg.goto('http://localhost:8789/');await pg.evaluate(t=>localStorage.setItem('bikepacking-planer-v2',JSON.stringify({trips:[t],active:t.id})),t);await pg.reload();await pg.waitForSelector('#rail .day.start');
 // Tippfläche = Element oder sein unsichtbar vergrößerter ::after-Bereich; Kartenquelle (Pflichtvermerk) und Text für Vorlesen ausgenommen
 const small=()=>pg.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&!e.closest('.attr,.fattr,[hidden]')&&!e.closest('#rail .day:not(.on)')};
  return [...document.querySelectorAll('button:not(.grab),a[href],[role=button],select,input:not([type=hidden]):not([type=checkbox]),.tabs a')].filter(vis).map(e=>{const r=e.getBoundingClientRect(),a=getComputedStyle(e,'::after');let w=r.width,h=r.height;if(a.content!=='none'&&a.position==='absolute'){w=Math.max(w,parseFloat(a.width)||0);h=Math.max(h,parseFloat(a.height)||0)}return {n:(e.getAttribute('aria-label')||e.textContent.trim()).slice(0,20),w:Math.round(w),h:Math.round(h)}}).filter(x=>x.w<44||x.h<44)});
 const tiny=()=>pg.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>{if(e.closest('svg,.stamp,[aria-hidden=true],.pp'))return false;const r=e.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight)return false;return [...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<11}).map(e=>e.textContent.trim().slice(0,20)+' '+getComputedStyle(e).fontSize));
 let s=await small();chk('Tour: alle Tippflächen mind. 44 × 44',!s.length,s);
 let f=await tiny();chk('Tour: kein Text unter 11 pt',!f.length,f);
 chk('Reisename oben mind. 44 hoch',await pg.$eval('#tName',e=>e.getBoundingClientRect().height>=44));
 chk('Untere Leiste: Beschriftung 11 pt',await pg.$eval('.tabs a',e=>parseFloat(getComputedStyle(e).fontSize)>=11));
 await pg.evaluate(()=>scrollTo(0,document.body.scrollHeight));await pg.waitForFunction(()=>scrollY>0);
 s=await small();chk('Nächte: alle Tippflächen mind. 44 × 44',!s.length,s);
 chk('Nächte: „+ Etappe“ mind. 44 hoch',await pg.$$eval('.btn.sm',x=>x.length>0&&x.every(e=>Math.max(e.getBoundingClientRect().height,parseFloat(getComputedStyle(e,'::after').height)||0)>=44)));
 await pg.evaluate(()=>scrollTo(0,0));await pg.waitForFunction(()=>scrollY===0);
 // Etappe öffnen → Blatt
 await pg.evaluate(()=>{const r=$('#rail'),c=r.querySelector('.day[data-k="1"]');r.scrollLeft=c.offsetLeft-(r.clientWidth-c.clientWidth)/2});await pg.waitForFunction(()=>SEL===1);
 await pg.waitForFunction(()=>Date.now()>LOCK);await pg.click('#rail .day[data-k="1"] h2, #rail .day[data-k="1"]');await pg.waitForSelector('#mDay:not([hidden])');
 s=await small();chk('Blatt: alle Tippflächen mind. 44 × 44',!s.length,s);
 chk('✕ bleibt nur für Vorlesen da (1 × 1)',await pg.$eval('.modal:not([hidden]) .xbtn',e=>{const r=e.getBoundingClientRect();return r.width<=1&&r.height<=1}));
 await pg.keyboard.press('Escape');await pg.waitForFunction(()=>![...document.querySelectorAll('.modal')].some(m=>!m.hidden));
 // Kontrast des Hinweistexts „antippen zum Schreiben“
 const lum=h=>{const m=h.match(/[\d.]+/g).map(Number).slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*m[0]+.7152*m[1]+.0722*m[2]};
 for(const sc of ['light','dark']){await pg.emulateMedia({colorScheme:sc});const c=await pg.evaluate(()=>{const p=document.createElement('p');p.className='ph';$('#rail .day.start').appendChild(p);const a=getComputedStyle(p).color,bg=getComputedStyle($('#rail .day.start')).backgroundColor;p.remove();return [a,bg]});
  const x=lum(c[0]),y=lum(c[1]),cr=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);chk(`Hinweistext ${sc==='light'?'hell':'dunkel'}: Kontrast mind. 4,5:1`,cr>=4.5,cr.toFixed(2))}
 // Bewegung reduzieren: « » springt ohne sanftes Scrollen
 chk('Bewegung reduzieren: kein sanftes Scrollen',await pg.evaluate(()=>SMB()==='auto'));
 const c2=await b.newContext({...devices['iPhone 13']});const p2=await c2.newPage();await p2.goto('http://localhost:8789/');chk('Ohne Einstellung: sanftes Scrollen',await p2.evaluate(()=>SMB()==='smooth'));await c2.close();
 chk('Keine Skriptfehler',!errs.length,errs);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
