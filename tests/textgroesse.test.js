/* Radpack-Test: textgroesse – Aufruf: node tests/textgroesse.test.js (Playwright + Chromium nötig)
   8.55 Schrift folgt der iPhone-Textgröße (Dynamic Type): Zuschlag --dt = Body-Größe − 17 px, höchstens +6 (größte normale Stufe),
   Fuß der Blätter höchstens +3. Fest bleiben Kopf oben, Leiste unten, Startbild, Zahlen in Kacheln, Routen-Summe.
   Chromium kennt -apple-system-body nicht: Die Regeln aus dem @supports-Block der App werden übernommen und die Wurzel-Schrift auf die Stufe gesetzt. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'anna@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const trip={id:'p1',name:'Probe',start:iso(20),persons:2,tent:true,tents:1,days:[{id:'a',type:'travel',from:'Daheim',to:'Aheim'},
 {id:'d0',type:'ride',from:'Aheim',to:'Nauders am Reschenpass',km:72,up:1600,dn:1100,min:320,country:'Österreich',acc:{status:'offen'}},
 {id:'d1',type:'ride',from:'Nauders',to:'Prad',km:58,up:900,dn:1500,min:260,country:'Italien',acc:{status:'offen'}},{id:'z',type:'travel',from:'Prad',to:'Daheim'}]};
const pack={items:[{id:'i1',t:'Regenjacke',c:'Radkleidung',m:'b',n:1,g:320},{id:'i7',t:'Kocher',c:'Küche',m:'c',n:1,sh:1,g:300}],bike:8.6};
const handler=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:'p1',data:trip,version:1,owner:'u1'}]);
 if(q.table==='trips'&&q.op==='update')return out([{version:2}]);
 if(q.table==='trip_members'&&q.op==='select')return out([]);
 if(q.table==='packs'&&q.op==='select')return out([{id:'u1',pack}]);
 if(q.table==='profiles'&&q.op==='select'){const cols=(q.cols||'').split(',');return out([{id:'u1',email:me.email,nick:'Anna'}].map(p=>Object.fromEntries(cols.map(c=>[c,p[c]]))))}
 return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8814,async()=>{
 const b=await chromium.launch();const errs=[];
 const mk=async()=>{const pg=await (await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})).newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('dialog',d=>d.accept());
  await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot|tile|openstreetmap|arcgis/,rt=>rt.abort());
  await pg.addInitScript(([l,t])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}));localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},[me,trip]);
  await pg.goto('http://localhost:8814/');await pg.waitForSelector('#rail .day.pack');await pg.waitForSelector('#rail .day[data-k="1"]');return pg};
 /* iPhone-Stufe nachstellen: Regeln des @supports-Blocks (ohne die html-Schrift) übernehmen, Wurzel-Schrift = Body-Größe der Stufe */
 const level=(pg,px)=>pg.evaluate(px=>{let st=document.getElementById('dtsim');if(!st){st=document.createElement('style');st.id='dtsim';document.head.appendChild(st)}
  let inner='';for(const sh of document.styleSheets)for(const r of sh.cssRules)if(r.conditionText&&/apple-system-body/.test(r.conditionText))for(const x of r.cssRules)if(!/^html\s*\{/.test(x.cssText))inner+=x.cssText;
  st.textContent=px?`html{font-size:${px}px}${inner}`:'';return inner},px);
 const fs_=(pg,sel)=>pg.$eval(sel,e=>parseFloat(getComputedStyle(e).fontSize));
 try{
 const pg=await mk();
 chk('Stilregeln: @supports mit -apple-system-body an der Wurzel',/@supports \(font:-apple-system-body\)\{html\{font:-apple-system-body\}/.test(fs.readFileSync(path.join(root,'index.html'),'utf8')));
 const inner=await level(pg,0);chk('Obergrenze +6, Blatt-Fuß +3',/1rem - 17px,\s*6px/.test(inner)&&/dlg-foot[^}]*1rem - 17px,\s*3px/.test(inner),inner);
 const sel={lbl:'#rail .day[data-k="1"] .stats small',body:'body',tab:'.tabs a',name:'#tName',big:'.readout .big',stat:'#rail .day[data-k="1"] .stats b',dest:'#rail .day[data-k="1"] .dest',spl:'#spl b'};
 const has={};for(const k in sel)has[k]=!!(await pg.$(sel[k]));
 const base={};for(const k in sel)if(has[k])base[k]=await fs_(pg,sel[k]);
 chk('Ohne iPhone-Einstellung: Grundschrift 16 px wie bisher',base.body===16,base);
 chk('Ohne iPhone-Einstellung: Leiste unten 11 px, Kachel-Beschriftung 11 px',base.tab===11&&base.lbl===11,base);
 const railTop=await pg.$eval('#rail',e=>e.getBoundingClientRect().top+scrollY);
 for(const [px,add] of [[17,0],[21,4],[23,6],[40,6]]){await level(pg,px);const n={};for(const k in sel)if(has[k])n[k]=await fs_(pg,sel[k]);
  chk(`Stufe ${px} pt: Text wächst um ${add}`,n.body===16+add&&n.lbl===base.lbl+add,{n,base});
  chk(`Stufe ${px} pt: Kopf, große Zahl, Leiste unten, Kachelzahlen fest`,n.tab===base.tab&&n.name===base.name&&n.big===base.big&&n.stat===base.stat&&(!has.spl||n.spl===base.spl),{n,base});
  chk(`Stufe ${px} pt: Ortsname auf der Karte um die Hälfte`,Math.abs(n.dest-(base.dest+add/2))<.01,{n,base});
  chk(`Stufe ${px} pt: Kartenleiste bleibt auf gleicher Höhe (Wischübergänge)`,Math.abs(await pg.$eval('#rail',e=>e.getBoundingClientRect().top+scrollY)-railTop)<1)}
 /* größte Bedienungshilfen-Stufe: Tag-Blatt */
 await level(pg,53);
 await pg.evaluate(()=>{const r=$('#rail'),c=r.querySelector('.day[data-k="1"]');r.scrollLeft=c.offsetLeft-(r.clientWidth-c.clientWidth)/2});await pg.waitForFunction(()=>SEL===1);
 await pg.waitForFunction(()=>Date.now()>LOCK);await pg.click('#rail .day[data-k="1"] h2, #rail .day[data-k="1"]');await pg.waitForSelector('#mDay:not([hidden])');
 const ft=await pg.evaluate(()=>[...document.querySelectorAll('#mDay .dlg-foot .btn')].filter(e=>e.offsetWidth).map(e=>{const r=e.getBoundingClientRect();return {t:e.textContent.trim(),r:Math.round(r.right),fs:parseFloat(getComputedStyle(e).fontSize)}}));
 chk('Tag-Blatt: Knöpfe unten ganz sichtbar',ft.length>0&&ft.every(x=>x.r<=390),ft);
 const fl=await pg.$$eval('#mDay label.f select, #mDay label.f input:not([type=checkbox])',x=>x.filter(e=>e.offsetWidth).map(e=>{const s=getComputedStyle(e);return {h:e.getBoundingClientRect().height,fs:parseFloat(s.fontSize),lh:parseFloat(s.lineHeight)||parseFloat(s.fontSize)*1.2}}));
 chk('Tag-Blatt: Eingabefelder wachsen mit (Text nicht abgeschnitten)',fl.length>0&&fl.every(x=>x.h>=x.fs*1.3+20),fl);
 await pg.keyboard.press('Escape');await pg.waitForFunction(()=>![...document.querySelectorAll('.modal')].some(m=>!m.hidden));
 /* Packliste Gemeinsam: Name nicht Buchstabe für Buchstabe */
 await pg.waitForFunction(()=>typeof PK!=='undefined'&&PK&&PK.d&&PK.d.items.length,null,{timeout:8000}).catch(async e=>{console.log(await pg.evaluate(()=>JSON.stringify(PK)));throw e});await pg.evaluate(()=>render());await pg.evaluate(()=>packOpen());await pg.waitForSelector('#mPack:not([hidden])');await pg.click('#mPack [data-act="pk-tab"][data-v="sh"], #mPack button:has-text("Gemeinsam")');
 await pg.waitForFunction(()=>[...document.querySelectorAll('#mPack .pk-n')].some(e=>e.textContent.includes('Kocher')),null,{timeout:8000}).catch(async e=>{console.log(await pg.$eval('#mPack',m=>m.innerText.slice(0,600)));throw e});
 const kn=await pg.evaluate(()=>{const e=[...document.querySelectorAll('#mPack .pk-n')].find(e=>e.textContent.includes('Kocher'));const s=getComputedStyle(e);return {h:e.getBoundingClientRect().height,lh:parseFloat(s.lineHeight)||parseFloat(s.fontSize)*1.45,w:e.scrollWidth,cw:e.clientWidth}});
 chk('Packliste Gemeinsam: „Kocher“ in einer Zeile',kn.h<kn.lh*1.5&&kn.w<=kn.cw+1,kn);
 const ov=await pg.$$eval('#mPack .pk-list>li',x=>x.filter(e=>e.offsetWidth).flatMap(li=>[...li.children].filter(c=>c.getBoundingClientRect().right>li.getBoundingClientRect().right+1).map(c=>c.className)));
 chk('Packliste: nichts ragt aus den Zeilen',!ov.length,ov);
 await pg.keyboard.press('Escape');
 /* Standardgröße: Zeilen der Packliste unverändert einzeilig */
 await level(pg,0);await pg.evaluate(()=>packOpen());await pg.waitForSelector('#mPack:not([hidden])');
 const one=await pg.$$eval('#mPack .pk-list>li',x=>x.filter(e=>e.offsetWidth&&e.querySelector('.pk-row')).map(li=>{const t=[...li.children].map(c=>c.getBoundingClientRect().top);return Math.max(...t)-Math.min(...t)}));
 chk('Standardgröße: Packliste-Zeilen bleiben einzeilig',one.length>0&&one.every(d=>d<20),one);
 chk('Keine Skriptfehler',!errs.length,errs);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
