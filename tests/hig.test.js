/* Radpack-Test: hig – Aufruf: node tests/hig.test.js (Playwright + Chromium nötig)
   8.36 Apple-Richtlinien: Tippflächen mind. 44 pt, Text mind. 11 pt, Hinweistext mit genug Kontrast, kein sanftes Scrollen bei „Bewegung reduzieren“.
   Erweitert auf die ganze App: Packliste (Karte, Blatt Meine/Gemeinsam, Hinzufügen, Vorlage, Gegenstand), Konto (angemeldet/abgemeldet),
   Anmeldeseite und Mac-Ansicht (1440 × 900); Kontrast für allen sichtbaren Text, hell und dunkel.
   Werte aus Apples HIG (Accessibility, Stand März 2025):
   - Tippfläche: iPhone Standard 44 × 44 pt (Minimum 28), Mac Standard 28 × 28 pt (Minimum 20) – geprüft wird jeweils der Standardwert.
   - Text: iPhone mind. 11 pt (Standard 17), Mac mind. 10 pt (Standard 13).
   - Kontrast: bis 17 pt 4,5:1, ab 18 pt oder fett 3:1.
   Dazu: jeder Knopf hat einen Namen für VoiceOver; bei der größten unterstützten iPhone-Textgröße (+6 pt, 8.55) wird kein Text abgeschnitten.
   8.64: Packliste und Anmeldeseite auf 44 pt gebracht – seitdem ohne Ausnahme.
   8.66: Mac mit im Profil gewählter Etappe; dabei zählen auch die zurückgenommenen (blasseren) Karten; der 6-px-Farbstreifen am Kartenrand gilt nicht als Hintergrund.
   Gezählt wird nur, was wirklich zu sehen ist: nicht von einem Blatt verdeckt, nicht unsichtbar, nicht mitten im Ein-/Ausblenden. */
const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
/* Prüfer im Browser: __hig.tap(min) zu kleine Tippflächen, __hig.txt(min) zu kleiner Text, __hig.con() Text mit zu wenig Kontrast */
const PROBE=()=>{window.__hig={
 /* zu sehen = Mitte (im Fenster) trifft das Element selbst, nicht ein Blatt oder eine Leiste darüber */
 top(e,r){const x=Math.min(Math.max(r.left+r.width/2,1),innerWidth-1),y=Math.min(Math.max(r.top+r.height/2,1),innerHeight-1);const h=document.elementFromPoint(x,y);return !!h&&(h===e||e.contains(h)||h.contains(e))},
 vis(e){const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&!e.closest('.attr,.fattr,[hidden]')&&(this.dim||!e.closest('#rail .day:not(.on)'))&&this.top(e,r)},
 /* jede CSS-Farbe (auch color-mix/color(srgb …)) als [r,g,b,a] */
 rgba(c){const k=this._k||(this._k=document.createElement('canvas').getContext('2d',{willReadFrequently:true}));k.clearRect(0,0,1,1);k.fillStyle='#000';k.fillStyle=c;k.fillRect(0,0,1,1);const d=k.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255]},
 /* Tippfläche = Element oder sein unsichtbar vergrößerter ::after-Bereich; Kartenquelle (Pflichtvermerk), Griff und Text für Vorlesen ausgenommen.
    Häkchen-Felder zählen über ihr Label (das ist die Fläche zum Antippen). */
 tap(min){return [...document.querySelectorAll('button:not(.grab),a[href],[role=button],select,input:not([type=hidden]):not([type=checkbox]),.tabs a,summary,label:has(>input[type=checkbox])')].filter(e=>this.vis(e)).map(e=>{const r=e.getBoundingClientRect(),a=getComputedStyle(e,'::after');let w=r.width,h=r.height;if(a.content!=='none'&&a.position==='absolute'){w=Math.max(w,parseFloat(a.width)||0);h=Math.max(h,parseFloat(a.height)||0)}return {n:(e.getAttribute('aria-label')||e.textContent.trim()||e.className).replace(/\s+/g,' ').slice(0,28),w:Math.round(w),h:Math.round(h)}}).filter(x=>x.w<min||x.h<min)},
 /* Name für VoiceOver: aria-label, aria-labelledby, sichtbarer Text, title, Bild-alt; Eingabefelder auch über ihr Label */
 nameless(){const nm=e=>{const l=e.getAttribute('aria-label');if(l&&l.trim())return l;const lb=e.getAttribute('aria-labelledby');if(lb){const t=lb.split(/\s+/).map(i=>document.getElementById(i)).filter(Boolean).map(x=>x.textContent).join(' ').trim();if(t)return t}
   if(e.labels&&[...e.labels].some(x=>x.textContent.trim()))return 'label';if(/^(BUTTON|A|SUMMARY)$/.test(e.tagName)||e.getAttribute('role')==='button'){if(e.textContent.trim())return 'text';if([...e.querySelectorAll('img[alt],svg title')].some(x=>(x.alt||x.textContent||'').trim()))return 'img'}
   if(e.title&&e.title.trim())return 'title';return ''};
  return [...document.querySelectorAll('button,a[href],[role=button],select,input:not([type=hidden]),textarea,summary')].filter(e=>e.getClientRects().length&&!e.closest('[hidden],[aria-hidden=true]')&&getComputedStyle(e).visibility!=='hidden'&&!nm(e)).map(e=>e.outerHTML.slice(0,90))},
 /* abgeschnitten: Text läuft aus seinem Kasten (verdeckt oder „…“), oder die Seite wird breiter als das Fenster */
 cut(){const out=[];if(document.documentElement.scrollWidth>innerWidth+1)out.push('Seite breiter als Fenster: '+document.documentElement.scrollWidth);
  for(const e of document.querySelectorAll('body *')){if(e.closest('svg,.stamp,[aria-hidden=true],.pp,.xbtn'))continue;if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;if(!this.vis(e))continue;
   const s=getComputedStyle(e);if(s.overflowX==='visible'&&s.overflowY==='visible'&&s.textOverflow!=='ellipsis')continue;if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName))continue;
   if(e.scrollWidth>e.clientWidth+1||(s.overflowY!=='auto'&&s.overflowY!=='scroll'&&e.scrollHeight>e.clientHeight+1))out.push(e.textContent.trim().replace(/\s+/g,' ').slice(0,30)+' '+e.scrollWidth+'/'+e.clientWidth+'×'+e.scrollHeight+'/'+e.clientHeight)}return out},
 txt(min){return [...document.querySelectorAll('body *')].filter(e=>{if(e.closest('svg,.stamp,[aria-hidden=true],.pp'))return false;if(!this.vis(e))return false;return [...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<min}).map(e=>e.textContent.trim().slice(0,24)+' '+getComputedStyle(e).fontSize)},
 /* Kontrast nach WCAG-Formel wie in der HIG; Hintergrund = Schichten bis zur ersten deckenden, auf Weiß; über Bildern/Verläufen nicht messbar (übersprungen) */
 con(){const anim=document.getAnimations().map(a=>a.effect&&a.effect.target).filter(Boolean);const L=m=>{const v=m.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};
  const over=(f,b)=>[0,1,2].map(i=>f[i]*f[3]+b[i]*(1-f[3])).concat(1);const out=[];
  for(const e of document.querySelectorAll('body *')){if(e.closest('svg,.stamp,[aria-hidden=true],.pp,[disabled],.radph'))continue;if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;if(!this.vis(e))continue;if(anim.some(t=>t===e||t.contains(e)))continue;
   const lay=[];let img=false,op=1;for(let a=e;a;a=a.parentElement){const s=getComputedStyle(a);op*=parseFloat(s.opacity);if(s.backgroundImage!=='none'){img=true;break}{const pb=getComputedStyle(a,'::before');if(pb.content!=='none'&&pb.position==='absolute'&&!(parseFloat(pb.width)<a.getBoundingClientRect().width/2)){const c=this.rgba(pb.backgroundColor);if(c[3]>0){lay.push(c);if(c[3]>=1)break}}}/* gemalte Fläche per ::before (z. B. „Ich nehm’s“) */const c=this.rgba(s.backgroundColor);if(c[3]>0){lay.push(c);if(c[3]>=1)break}}
   if(img||op<.1)continue;let bg=[255,255,255,1];for(let i=lay.length-1;i>=0;i--)bg=over(lay[i],bg);
   const s=getComputedStyle(e),f=this.rgba(s.color);f[3]*=op;const fg=over(f,bg),x=L(fg),y=L(bg),cr=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);
   const need=(parseFloat(s.fontSize)>=18||parseInt(s.fontWeight)>=700)?3:4.5;if(cr<need)out.push(e.textContent.trim().replace(/\s+/g,' ').slice(0,24)+' '+cr.toFixed(2)+':1')}return out}}};
const me={id:'u1',email:'anna@example.org'};const iso=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE')};
const t={id:'h1',name:'Probe',start:iso(10),persons:4,rooms:2,tent:true,tents:1,notes:'',days:[{id:'a',type:'travel',from:'Daheim',to:'Aheim'},
 {id:'r1',type:'ride',from:'Aheim',to:'Bedorf',km:78,up:1450,dn:1200,min:330,country:'Österreich',acc:{name:'H1',status:'gebucht'}},
 {id:'r2',type:'ride',from:'Bedorf',to:'Cestadt',km:72,up:1600,dn:1100,min:320,country:'Italien',acc:{status:'offen'}},{id:'z',type:'travel',from:'Cestadt',to:'Daheim'}]};
const packs={};
const handler=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:t.id,data:t,version:1,owner:'u1'}]);
 if(q.table==='trips'&&q.op==='update')return out([{version:2}]);
 if(q.table==='trip_members'&&q.op==='select')return out([{trip_id:t.id,email:'ben@example.org',created_at:'2026-01-01T00:00:00Z',invited_by:'u1'}]);
 if(q.table==='packs'&&q.op==='select')return out(Object.values(packs).filter(x=>x.id===q.user.id));
 if(q.table==='packs'&&q.op==='upsert'){packs[q.payload.id]=q.payload;return out(null)}
 if(q.table==='profiles'&&q.op==='select')return out([{id:'u1',email:me.email,fig:null,nick:'Speiche',pack:null},{id:'u2',email:'ben@example.org',fig:null,nick:'Ben',pack:null}]);
 return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8789,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};const errs=[];
 /* angemeldet (nachgebaute Supabase) oder ohne Anmeldung; mit oder ohne Reise auf dem Gerät */
 const mk=async(opt,{sess=false,trip=true}={})=>{const pg=await (await b.newContext(opt)).newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('dialog',d=>d.accept());
  await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__stor',async()=>JSON.stringify({data:null,error:null}));await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/amazonaws|nominatim|komoot|tile|openstreetmap|arcgis/,rt=>rt.abort());
  await pg.addInitScript(PROBE);
  await pg.addInitScript(([l,s,tr])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);if(s)localStorage.setItem('fake-sb-session',JSON.stringify({user:l}));if(tr)localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:tr.id,trips:[tr],sync:{}}))}},[me,sess,trip?t:null]);
  await pg.goto('http://localhost:8789/');return pg};
 const noModal=pg=>pg.waitForFunction(()=>![...document.querySelectorAll('.modal')].some(m=>!m.hidden));
 const settle=pg=>pg.waitForFunction(()=>!document.querySelector('#spl:not(.out)')&&!document.getAnimations().some(a=>a.playState==='running'&&a.effect&&a.effect.getComputedTiming().iterations!==Infinity));
 /* größte unterstützte iPhone-Textgröße nachstellen (wie textgroesse.test.js): Regeln des @supports-Blocks übernehmen, Wurzel-Schrift = 17 + 6 px */
 const level=(pg,px)=>pg.evaluate(px=>{let st=document.getElementById('dtsim');if(!st){st=document.createElement('style');st.id='dtsim';document.head.appendChild(st)}
  let inner='';for(const sh of document.styleSheets)for(const r of sh.cssRules)if(r.conditionText&&/apple-system-body/.test(r.conditionText))for(const x of r.cssRules)if(!/^html\s*\{/.test(x.cssText))inner+=x.cssText;
  st.textContent=px?`html{font-size:${px}px}${inner}`:'';return getComputedStyle(document.body).fontSize},px);
 /* alle drei Prüfungen auf dem gerade sichtbaren Bild, Kontrast hell und dunkel */
 const screen=async(pg,name,dev)=>{const [mt,mx]=dev==='mac'?[28,10]:[44,11];await settle(pg);
  const s=await pg.evaluate(m=>__hig.tap(m),mt);chk(`${name}: alle Tippflächen mind. ${mt} × ${mt}`,!s.length,s);
  const f=await pg.evaluate(m=>__hig.txt(m),mx);chk(`${name}: kein Text unter ${mx} pt`,!f.length,f);
  for(const sc of ['light','dark']){await pg.emulateMedia({colorScheme:sc});await settle(pg);const c=await pg.evaluate(()=>__hig.con());chk(`${name}: Kontrast ${sc==='light'?'hell':'dunkel'} ausreichend`,!c.length,c)}
  await pg.emulateMedia({colorScheme:'light'});await settle(pg);
  const nl=await pg.evaluate(()=>__hig.nameless());chk(`${name}: jeder Knopf hat einen Namen für VoiceOver`,!nl.length,nl);
  if(dev==='iphone'){const dt=await level(pg,23);await settle(pg);const c=await pg.evaluate(()=>__hig.cut());chk(`${name}: größte Textgröße – nichts abgeschnitten`,dt==='22px'&&!c.length,{body:dt,c});await level(pg,0);await settle(pg)}};
 try{
 /* ---- Kontrolle des Prüfers: findet er absichtlich falsche Stellen? ---- */
 {const pg=await mk({...devices['iPhone 13']});await pg.waitForSelector('#rail .day.start');await settle(pg);
  const r=await pg.evaluate(()=>{const d=document.createElement('div');d.id='hx';d.style.cssText='position:fixed;left:10px;top:200px;z-index:999;background:#fff;padding:20px';d.innerHTML='<button style="width:30px;height:30px">x</button><span style="font-size:9px;color:#000">Klein</span><span style="color:#bbb">Blass</span>';document.body.appendChild(d);
   const o={tap:__hig.tap(44).some(x=>x.n==='x'),txt:__hig.txt(11).some(x=>/Klein/.test(x)),con:__hig.con().some(x=>/Blass/.test(x))};d.innerHTML='<span style="color:#555">Gut</span>';o.ok=!__hig.con().some(x=>/Gut/.test(x));
   const m=document.createElement('div');m.style.cssText='position:fixed;inset:0;z-index:1000;background:#fff';document.body.appendChild(m);d.innerHTML='<span style="color:#ddd">Verdeckt</span>';o.cov=!__hig.con().some(x=>/Verdeckt/.test(x));m.remove();d.remove();return o});
  const r2=await pg.evaluate(()=>{const d=document.createElement('div');d.style.cssText='position:fixed;left:10px;top:200px;z-index:999;background:#fff;padding:20px';d.innerHTML='<button id="hxb"><svg width="20" height="20"></svg></button><button aria-label="Mit Namen"><svg width="20" height="20"></svg></button><div style="width:40px;overflow:hidden;white-space:nowrap">Sehr langer Text</div><div style="width:60px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">Auch ein langer Text</div>';document.body.appendChild(d);
   const n=__hig.nameless(),c=__hig.cut();d.remove();return {nameless:n.some(x=>/hxb/.test(x))&&!n.some(x=>/Mit Namen/.test(x)),cut:c.some(x=>/^Sehr langer/.test(x))&&c.some(x=>/^Auch ein/.test(x))}});
  chk('Prüfer findet Knopf ohne Namen und abgeschnittenen Text (auch mit „…“)',r2.nameless&&r2.cut,r2);
  chk('Prüfer findet zu kleine Tippfläche, zu kleinen Text und blassen Text',r.tap&&r.txt&&r.con,r);chk('Prüfer: guter Kontrast und verdeckter Text zählen nicht',r.ok&&r.cov,r);await pg.context().close()}

 /* ---- iPhone, ohne Anmeldung (wie seit 8.36) ---- */
 const ctx=await b.newContext({...devices['iPhone 13'],reducedMotion:'reduce'});const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.addInitScript(PROBE);await pg.route(/amazonaws|nominatim|komoot|supabase\.co|tile|openstreetmap|arcgis/,rt=>rt.abort());
 await pg.goto('http://localhost:8789/');await pg.evaluate(t=>localStorage.setItem('bikepacking-planer-v2',JSON.stringify({trips:[t],active:t.id})),t);await pg.reload();await pg.waitForSelector('#rail .day.start');
 await screen(pg,'Tour','iphone');
 chk('Reisename oben mind. 44 hoch',await pg.$eval('#tName',e=>e.getBoundingClientRect().height>=44));
 chk('Untere Leiste: Beschriftung 11 pt',await pg.$eval('.tabs a',e=>parseFloat(getComputedStyle(e).fontSize)>=11));
 await pg.evaluate(()=>scrollTo(0,document.body.scrollHeight));await pg.waitForFunction(()=>scrollY>0);
 await screen(pg,'Nächte','iphone');
 chk('Nächte: „+ Etappe“ mind. 44 hoch',await pg.$$eval('.btn.sm',x=>x.length>0&&x.every(e=>Math.max(e.getBoundingClientRect().height,parseFloat(getComputedStyle(e,'::after').height)||0)>=44)));
 await pg.evaluate(()=>scrollTo(0,0));await pg.waitForFunction(()=>scrollY===0);
 await pg.evaluate(()=>{const r=$('#rail'),c=r.querySelector('.day[data-k="1"]');r.scrollLeft=c.offsetLeft-(r.clientWidth-c.clientWidth)/2});await pg.waitForFunction(()=>SEL===1);
 await pg.waitForFunction(()=>Date.now()>LOCK);await pg.click('#rail .day[data-k="1"] h2, #rail .day[data-k="1"]');await pg.waitForSelector('#mDay:not([hidden])');
 await screen(pg,'Etappen-Blatt','iphone');
 chk('✕ bleibt nur für Vorlesen da (1 × 1)',await pg.$eval('.modal:not([hidden]) .xbtn',e=>{const r=e.getBoundingClientRect();return r.width<=1&&r.height<=1}));
 await pg.keyboard.press('Escape');await noModal(pg);
 // Kontrast des Hinweistexts „antippen zum Schreiben“ (steht nur im Leer-Zustand da, darum eingefügt)
 const lum=h=>{const m=h.match(/[\d.]+/g).map(Number).slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*m[0]+.7152*m[1]+.0722*m[2]};
 for(const sc of ['light','dark']){await pg.emulateMedia({colorScheme:sc});const c=await pg.evaluate(()=>{const p=document.createElement('p');p.className='ph';$('#rail .day.start').appendChild(p);const a=getComputedStyle(p).color,bg=getComputedStyle($('#rail .day.start')).backgroundColor;p.remove();return [a,bg]});
  const x=lum(c[0]),y=lum(c[1]),cr=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);chk(`Hinweistext ${sc==='light'?'hell':'dunkel'}: Kontrast mind. 4,5:1`,cr>=4.5,cr.toFixed(2))}
 await pg.emulateMedia({colorScheme:'light'});
 await pg.evaluate(()=>pgOpen('acct'));await pg.waitForSelector('#pgAcct:not([hidden])');await screen(pg,'Konto ohne Anmeldung','iphone');
 // Bewegung reduzieren: « » springt ohne sanftes Scrollen
 chk('Bewegung reduzieren: kein sanftes Scrollen',await pg.evaluate(()=>SMB()==='auto'));
 const c2=await b.newContext({...devices['iPhone 13']});const p2=await c2.newPage();await p2.goto('http://localhost:8789/');chk('Ohne Einstellung: sanftes Scrollen',await p2.evaluate(()=>SMB()==='smooth'));await c2.close();
 await ctx.close();

 /* ---- Anmeldeseite (ohne Anmeldung, ohne Reise), iPhone und Mac ---- */
 for(const [dev,opt] of [['iphone',devices['iPhone 13']],['mac',{viewport:{width:1440,height:900}}]]){const p=await mk(opt,{trip:false});await p.waitForFunction(()=>AUTHOK&&document.querySelector('#lpage #fAuth'));
  await screen(p,`${dev==='mac'?'Mac':'iPhone'} Anmeldeseite`,dev);await p.context().close()}

 /* ---- angemeldet: Packliste und Konto, iPhone und Mac; am Mac auch Tour, Nächte, Etappen-Blatt ---- */
 for(const [dev,opt] of [['iphone',devices['iPhone 13']],['mac',{viewport:{width:1440,height:900}}]]){const D=dev==='mac'?'Mac ':'';
  for(const k in packs)delete packs[k];/* jedes Gerät beginnt ohne Vorlage */
  const p=await mk(opt,{sess:true});await p.waitForFunction(()=>document.querySelector('#rail .day.pack')&&document.querySelector('#rail .day.start')&&AUTHOK&&Date.now()>LOCK);
  if(dev==='mac'){await p.evaluate(()=>railEnd(false));await p.waitForFunction(()=>!PON&&Date.now()>LOCK);await screen(p,'Mac Tour','mac');
   /* 8.66: gewählte Etappe – die anderen Karten treten zurück, ihre Schrift muss trotzdem lesbar bleiben */
   await p.click('#ridge [data-rk="1"] rect',{force:true});await p.waitForFunction(()=>SEL===1&&/saturate/.test(getComputedStyle($('#rail .day:not(.on)')).filter)&&Date.now()>LOCK&&!document.getAnimations().some(x=>x.playState==='running'&&x.effect?.target?.classList?.contains('day')));await p.evaluate(()=>{__hig.dim=true});await screen(p,'Mac Tour, Etappe im Profil gewählt (auch die zurückgenommenen Karten)','mac');await p.evaluate(()=>{__hig.dim=false});
   await p.evaluate(()=>railEnd(false));await p.waitForFunction(()=>!PON&&SEL==null&&Date.now()>LOCK);
   await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));await p.waitForFunction(()=>scrollY>0);await screen(p,'Mac Nächte','mac');await p.evaluate(()=>scrollTo(0,0));await p.waitForFunction(()=>scrollY===0);
   await p.evaluate(()=>dayOpen(1));await p.waitForSelector('#mDay:not([hidden])');await screen(p,'Mac Etappen-Blatt','mac');await p.keyboard.press('Escape');await noModal(p)}
  await p.waitForFunction(()=>Date.now()>LOCK);await p.evaluate(()=>packOpen());await p.waitForSelector('#mPack:not([hidden])');await p.waitForSelector('#mPack:not([hidden]) .pk-empty');await screen(p,D+'Packliste ohne Vorlage',dev);
  await p.click('#mPack [data-act="pk-start"]');await p.waitForFunction(()=>myT()&&myT().items.length>100&&document.querySelector('#pkBody .pk-row'));
  await screen(p,D+'Packliste Meine',dev);
  await p.click('#pkBody [data-act="pk-tab"][data-v="sh"]');await p.waitForSelector('#pkBody [data-act="pk-tab"][data-v="sh"][aria-pressed="true"]');await screen(p,D+'Packliste Gemeinsam',dev);
  await p.click('#pkBody [data-act="pk-tab"][data-v="me"]');await p.waitForSelector('#pkBody [data-act="pk-tab"][data-v="me"][aria-pressed="true"]');
  await p.click('#pkBody [data-act="pk-add"]');await p.waitForSelector('#mPackAdd:not([hidden])');await screen(p,D+'Packliste Hinzufügen',dev);
  await p.keyboard.press('Escape');await p.waitForSelector('#mPackAdd',{state:'hidden'});
  await p.click('#pkBody [data-act="pk-tpl"]');await p.waitForSelector('#mPackT:not([hidden]) details.pk-cat');await p.evaluate(()=>{document.querySelector('#mPackT details.pk-cat').open=true});await screen(p,D+'Vorlage',dev);
  await p.click('#ptBody [data-act="pi-open"] >> nth=0');await p.waitForSelector('#mPackI:not([hidden])');await screen(p,D+'Gegenstand',dev);
  for(const m of ['mPackI','mPackT','mPack']){await p.keyboard.press('Escape');await p.waitForSelector('#'+m,{state:'hidden'})}
  await p.evaluate(()=>{$('#rail').scrollLeft=0});await p.waitForFunction(()=>PON&&Date.now()>LOCK);await screen(p,D+'Tour mit Packliste-Karte',dev);
  await p.evaluate(()=>pgOpen('acct'));await p.waitForSelector('#pgAcct:not([hidden])');await screen(p,D+'Konto',dev);
  await p.evaluate(()=>{document.querySelectorAll('#pgAcct details').forEach(d=>d.open=true);scrollTo(0,document.body.scrollHeight)});await screen(p,D+'Konto unten, „Über die App“ offen',dev);
  /* 8.68: Frühere Stände (Liste, Rückfrage) und gelöschte Reisen – mit nachgestelltem Verlauf */
  await p.evaluate(()=>{pgOpen(null);const t=cur(),a=clone(t),c=clone(t);a.days=a.days.slice(0,1);c.name='Alt';HI={id:t.id,pick:null,rows:[{hid:3,op:'update',saved_at:new Date().toISOString(),saved_by:USER.id,data:a},{hid:2,op:'update',saved_at:new Date(Date.now()-864e5).toISOString(),saved_by:'x',data:c}]};histRender();openM('mHist')});
  await p.waitForSelector('#mHist:not([hidden]) [data-act=h-pick]');await screen(p,D+'Frühere Stände',dev);
  await p.click('#hBody [data-act=h-pick] >> nth=0');await p.waitForSelector('#hFoot:not([hidden])');await screen(p,D+'Frühere Stände, Rückfrage',dev);
  await p.keyboard.press('Escape');await p.waitForSelector('#mHist',{state:'hidden'});
  await p.evaluate(async()=>{pgOpen('trips');await delPull();DELT=[{hid:9,id:'gone',at:new Date().toISOString(),n:3,name:'Mosel'}];tripsRender();scrollTo(0,document.body.scrollHeight)});await p.waitForSelector('#pgTrips [data-act=h-undel]');await screen(p,D+'Reisen mit gelöschter Reise',dev);
  await p.context().close()}
 chk('Keine Skriptfehler',!errs.length,errs);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
