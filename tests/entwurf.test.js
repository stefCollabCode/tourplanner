/* Radpack-Test: entwurf – Eingaben im offenen Tag-Blatt (8.51), im Assistenten und bei „Gefahrene Tour“ (8.56) überstehen das Beenden der App
   Aufruf: node tests/entwurf.test.js (Playwright + Chromium nötig). Ohne Anmeldung, Reise nur auf dem Gerät. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const LSK='bikepacking-planer-v2',DK=LSK+'-draft',DW=LSK+'-draftw',DG=LSK+'-draftg';
const trip={id:'t1',name:'Alpen',start:'2027-06-01',persons:2,days:[{id:'d1',type:'ride',from:'Füssen',to:'Landeck',km:72,acc:{}},{id:'d2',type:'ride',from:'Landeck',to:'Meran',km:95,acc:{}},{id:'d3',type:'rest',from:'Meran',to:'Meran',acc:{}}]};
let pass=0,fail=0;const chk=(m,c,x)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m+(c?'':' '+JSON.stringify(x)))};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8792,async()=>{
 const b=await chromium.launch();try{
 const ctx=await b.newContext({viewport:{width:390,height:844}});await ctx.exposeFunction('__sb',()=>JSON.stringify({data:[],error:null}));await ctx.exposeFunction('__auth',()=>'{}');
 await ctx.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await ctx.route(/nominatim|amazonaws|komoot|booking|airbnb|google/,rt=>rt.abort());
 await ctx.addInitScript(([trip,LSK])=>{if(!localStorage.getItem('seeded')){localStorage.clear();localStorage.setItem('seeded',1);localStorage.setItem(LSK,JSON.stringify({trips:[trip],active:'t1',sync:{}}))}},[trip,LSK]);
 const errs=[];const open=async()=>{const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('dialog',d=>d.dismiss());await pg.goto('http://localhost:8792/');await pg.waitForFunction(()=>typeof S!=='undefined'&&cur());await pg.waitForTimeout(300);return pg};
 const shut=pg=>pg.close({runBeforeUnload:true});
 /* openM setzt 30 ms nach dem Öffnen den Fokus (erstes Feld bzw. Überschrift); erst danach tippen, sonst landet der Text im falschen Feld */
 const settled=(pg,id)=>pg.waitForFunction(id=>document.getElementById(id).contains(document.activeElement),id,{timeout:5000});
 const draft=pg=>pg.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),DK);
 const sheet=pg=>pg.evaluate(()=>!document.getElementById('mDay').hidden&&D&&D.i);
 const setLS=(pg,v)=>pg.evaluate(([k,v])=>v?localStorage.setItem(k,JSON.stringify(v)):localStorage.removeItem(k),[DK,v]);

 /* 1: tippen, App „beendet“, neu geöffnet */
 let pg=await open();await pg.evaluate(()=>dayOpen(1));await settled(pg,'mDay');chk('Nur geöffnet, nichts geändert: kein Entwurf',!(await draft(pg)));
 await pg.fill('#dTo','Bozen');await pg.click('#mDay [data-act=c-add]');await pg.fill('#cList [data-c="0"] [data-k=name]','Hotel Post');
 await pg.waitForFunction(k=>{const x=JSON.parse(localStorage.getItem(k)||'null');return x&&x.d.cands&&x.d.cands[0]&&x.d.cands[0].name==='Hotel Post'},DK);
 chk('Entwurf wird beim Tippen gesichert',(await draft(pg)).d.to==='Bozen');
 await shut(pg);pg=await open();await pg.waitForFunction(()=>!document.getElementById('mDay').hidden,null,{timeout:5000}).catch(()=>{});
 chk('Neustart: Tag-Blatt wieder offen, richtiger Tag',await sheet(pg)===1,await sheet(pg));
 chk('… mit den Eingaben (Ziel, Option)',await pg.inputValue('#dTo')==='Bozen'&&await pg.inputValue('#cList [data-c="0"] [data-k=name]')==='Hotel Post');
 chk('… Hinweis angezeigt (nach dem Startbild)',await pg.waitForFunction(()=>/wiederhergestellt/.test(document.body.innerText),null,{timeout:8000}).then(()=>true).catch(()=>false));await pg.waitForTimeout(600);
 chk('… Reise selbst noch unverändert (erst Speichern übernimmt)',await pg.evaluate(()=>cur().days[1].to)==='Meran');
 await pg.screenshot({path:'/tmp/entwurf-wiederhergestellt.png'});
 /* 2: Speichern übernimmt und löscht den Entwurf; Rückfrage beim Schließen bleibt (Entwurf gilt als geändert) */
 await pg.evaluate(()=>{dayCancel()});await pg.waitForSelector('#mAsk');chk('Wiederhergestellt gilt als ungespeichert (Rückfrage)',!!await pg.$('#mAsk [data-v=save]'));
 await pg.click('#mAsk [data-v=save]');await pg.waitForFunction(()=>document.getElementById('mDay').hidden);
 chk('Speichern: übernommen, Entwurf gelöscht',await pg.evaluate(()=>cur().days[1].to)==='Bozen'&&await pg.evaluate(()=>cur().days[1].cands[0].name)==='Hotel Post'&&!(await draft(pg)));
 await shut(pg);pg=await open();chk('Danach Neustart: kein Blatt offen',(await sheet(pg))===false);
 /* 3: Verwerfen löscht den Entwurf */
 await pg.evaluate(()=>dayOpen(0));await settled(pg,'mDay');await pg.fill('#dFrom','Reutte');await pg.waitForFunction(k=>!!localStorage.getItem(k),DK);
 await pg.evaluate(()=>{dayCancel()});await pg.click('#mAsk [data-v=drop]');await pg.waitForFunction(()=>document.getElementById('mDay').hidden);
 chk('Verwerfen: Entwurf gelöscht, Reise unverändert',!(await draft(pg))&&await pg.evaluate(()=>cur().days[0].from)==='Füssen');
 /* 4: sofort nach dem Tippen beendet (vor der Wartezeit) – gesichert beim Verlassen der Seite */
 await pg.evaluate(()=>dayOpen(0));await settled(pg,'mDay');await pg.fill('#dKm','80');await shut(pg);pg=await open();await pg.waitForFunction(()=>!document.getElementById('mDay').hidden,null,{timeout:5000}).catch(()=>{});
 chk('Sofort beendet: trotzdem wiederhergestellt',await sheet(pg)===0&&await pg.inputValue('#dKm')==='80',await sheet(pg));
 await pg.evaluate(()=>{dayCancel()});await pg.click('#mAsk [data-v=drop]');
 /* 5: verschobener Tag wird über die Kennung gefunden */
 const base={u:'',trip:'t1',day:'d3',d:Object.assign({},trip.days[2],{note:'Wäsche waschen'}),dt:'',at:Date.now()};
 await setLS(pg,base);await pg.evaluate(()=>{const t=cur();t.days.unshift(t.days.pop());saveLocal()});await shut(pg);pg=await open();await pg.waitForFunction(()=>!document.getElementById('mDay').hidden,null,{timeout:5000}).catch(()=>{});
 chk('Tag inzwischen verschoben: richtiger Tag geöffnet',await sheet(pg)===0&&await pg.evaluate(()=>D.d.id==='d3'&&D.d.note==='Wäsche waschen'));
 await pg.evaluate(()=>{dayCancel()});await pg.click('#mAsk [data-v=drop]');
 /* 6: veraltet, fremde Person, Tag/Reise weg, kaputt → nicht geöffnet und gelöscht */
 for(const [name,v] of [['älter als 7 Tage',{...base,at:Date.now()-8*864e5}],['andere Person',{...base,u:'u9'}],['Tag gelöscht',{...base,day:'dX',d:{...base.d,id:'dX'}}],['Reise weg',{...base,trip:'tX'}],['kaputt',{trip:'t1',day:'d1',d:'<b>x</b>',at:Date.now()}]]){
  await setLS(pg,v);await shut(pg);pg=await open();await pg.waitForTimeout(300);chk('Entwurf '+name+': nicht geöffnet, gelöscht',(await sheet(pg))===false&&!(await draft(pg)))}
 await pg.evaluate(k=>localStorage.setItem(k,'{kaputt'),DK);await shut(pg);pg=await open();chk('Unlesbarer Entwurf: App startet normal',(await sheet(pg))===false&&!!(await pg.evaluate(()=>cur())));
 /* 7: HTML im Entwurf wird nur als Text gezeigt */
 await setLS(pg,{...base,day:'d1',d:Object.assign({},trip.days[0],{to:'<img src=x onerror="window.__x=1">'})});await shut(pg);pg=await open();await pg.waitForFunction(()=>!document.getElementById('mDay').hidden,null,{timeout:5000}).catch(()=>{});
 chk('HTML im Entwurf nur als Text',await pg.evaluate(()=>!window.__x&&document.getElementById('dTo').value.startsWith('<img')));

 /* ---------- 8.56: Assistent ---------- */
 const tap=(pg,sel)=>pg.$eval(sel,e=>e.click());
 await pg.evaluate(()=>{closeM('mDay');D=null});
 const has=(pg,k)=>pg.evaluate(k=>!!localStorage.getItem(k),k);const isOpen=(pg,id)=>pg.evaluate(id=>!document.getElementById(id).hidden,id);
 const waitOpen=(pg,id)=>pg.waitForFunction(id=>!document.getElementById(id).hidden,id,{timeout:5000}).catch(()=>{});
 await pg.evaluate(()=>wizOpen('new'));await settled(pg,'mWiz');chk('Neue Reise nur geöffnet: kein Entwurf',!(await has(pg,DW)));
 await pg.fill('#wName','Elbe 2028');await pg.fill('#wNotes','Treffpunkt Dresden Hbf');await pg.fill('#wArrD','2028-05-01');await pg.fill('#wStart','2028-05-02');
 await tap(pg,'#wNext');await pg.waitForSelector('#wBody [data-act=w-add]');await tap(pg,'#wBody [data-act=w-add][data-type=ride]');await pg.locator('#wBody [data-row] [data-k=to]').last().fill('Meißen');
 await shut(pg);pg=await open();await waitOpen(pg,'mWiz');
 const w=await pg.evaluate(()=>W&&{step:W.step,name:W.t.name,notes:W.t.notes,arr:W.t.arrDate,days:W.t.days.length,to:W.t.days.map(d=>d.to)});
 chk('Neue Reise: Assistent wieder offen, gleicher Schritt',await isOpen(pg,'mWiz')&&w&&w.step===2,w);
 chk('… Name, Text, Anreise und neue Etappe da',w&&w.name==='Elbe 2028'&&w.notes==='Treffpunkt Dresden Hbf'&&w.arr==='2028-05-01'&&w.to.includes('Meißen'),w);
 chk('… Hinweis „neue Reise wiederhergestellt“',await pg.waitForFunction(()=>/neue Reise wiederhergestellt/.test(document.body.innerText),null,{timeout:8000}).then(()=>true).catch(()=>false));
 chk('… noch keine Reise angelegt',await pg.evaluate(()=>S.trips.length)===1);
 await pg.screenshot({path:'/tmp/entwurf-assistent.png'});
 await tap(pg,'#wNext');await tap(pg,'#wSave');await pg.waitForFunction(()=>document.getElementById('mWiz').hidden);
 chk('Anlegen: Reise da, Entwurf gelöscht',await pg.evaluate(()=>S.trips.some(t=>t.name==='Elbe 2028'&&t.days.some(d=>d.to==='Meißen')))&&!(await has(pg,DW)));
 await pg.evaluate(()=>{S.active='t1';render()});
 /* Reise bearbeiten */
 await pg.evaluate(()=>wizOpen('edit'));await settled(pg,'mWiz');await pg.fill('#wNotes','Neuer Text');await shut(pg);pg=await open();await waitOpen(pg,'mWiz');
 chk('Reise bearbeiten: wiederhergestellt, richtige Reise aktiv',await pg.evaluate(()=>W&&W.mode==='edit'&&W.t.id==='t1'&&W.t.notes==='Neuer Text'&&S.active==='t1'));
 await pg.evaluate(()=>{wizCancel()});await pg.waitForSelector('#mAsk');await tap(pg,'#mAsk [data-v=drop]');await pg.waitForFunction(()=>document.getElementById('mWiz').hidden);
 chk('Verwerfen: Entwurf gelöscht, Reise unverändert',!(await has(pg,DW))&&await pg.evaluate(()=>cur().notes)!=='Neuer Text');
 /* ---------- 8.56: Gefahrene Tour ---------- */
 await pg.evaluate(()=>{S.active='t1';render();gdOpen(cur().days.findIndex(d=>d.id==='d1'))});await settled(pg,'mDone');await tap(pg,'#mDone [data-act=gd-hand]');await pg.fill('#gdKm','74,5');await pg.fill('#gdMin','5:10');
 await tap(pg,'#mDone .stpick [data-v=kuchen]');await shut(pg);pg=await open();await waitOpen(pg,'mDone');
 const g=await pg.evaluate(()=>GD&&{mode:GD.mode,st:GD.st,km:document.getElementById('gdKm')&&document.getElementById('gdKm').value,min:document.getElementById('gdMin')&&document.getElementById('gdMin').value});
 chk('Gefahrene Tour: Blatt wieder offen mit km, Zeit und Stempel',g&&g.mode==='hand'&&g.km==='74,5'&&g.min==='5:10'&&g.st==='kuchen',g);
 chk('… Hinweis',await pg.waitForFunction(()=>/gefahrenen Tour wiederhergestellt/.test(document.body.innerText),null,{timeout:8000}).then(()=>true).catch(()=>false));
 await tap(pg,'#mDone [data-act=gd-save]');await pg.waitForFunction(()=>document.getElementById('mDone').hidden);
 chk('Speichern: eingetragen, Entwurf gelöscht',await pg.evaluate(()=>{const x=cur().days.find(d=>d.id==='d1').done;const e=x&&Object.values(x)[0];return !!e&&e.km===74.5&&e.st==='kuchen'})&&!(await has(pg,DG)));
 /* jüngster Entwurf gewinnt, ältere verworfen */
 await setLS(pg,{...base,day:'d1',d:Object.assign({},trip.days[0],{note:'alt'}),at:Date.now()-60000});
 await pg.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[DG,{u:'',trip:'t1',day:'d2',g:{mode:'hand'},v:{gdKm:'99'},at:Date.now()}]);
 await shut(pg);pg=await open();await waitOpen(pg,'mDone');
 chk('Zwei Entwürfe: nur der jüngste geöffnet, der ältere verworfen',await isOpen(pg,'mDone')&&!(await isOpen(pg,'mDay'))&&!(await has(pg,DK))&&await pg.evaluate(()=>document.getElementById('gdKm').value)==='99');
 await pg.evaluate(()=>{gdCancel()});await pg.waitForSelector('#mAsk');await tap(pg,'#mAsk [data-v=drop]');
 /* kaputte Assistent-Entwürfe */
 for(const [name,v] of [['Reise fehlt (bearbeiten)',{u:'',trip:'tX',w:{mode:'edit',step:1,t:{id:'tX',days:[]}},at:Date.now()}],['falsche Art',{u:'',w:{mode:'x',t:{}},at:Date.now()}],['Tage kaputt',{u:'',w:{mode:'new',step:9,t:{id:'n1',name:'<b>x</b>',days:'kaputt',arrDate:'<script>'}},at:Date.now()}]]){
  await pg.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[DW,v]);await shut(pg);pg=await open();await pg.waitForTimeout(300);
  const o=await isOpen(pg,'mWiz');if(name==='Tage kaputt')chk('Assistent-Entwurf mit kaputten Werten: bereinigt geöffnet, HTML nur als Text',o&&await pg.evaluate(()=>W.step===3&&Array.isArray(W.t.days)&&!W.t.arrDate&&W.t.name==='<b>x</b>'&&!document.querySelector('#mWiz b:not(.wch b):not(.wrh b)')));
  else chk('Assistent-Entwurf '+name+': nicht geöffnet, gelöscht',!o&&!(await has(pg,DW)));
  if(o){await pg.evaluate(()=>{wizCancel()});await pg.waitForSelector('#mAsk');await tap(pg,'#mAsk [data-v=drop]')}}
 chk('Keine Skriptfehler',!errs.length,errs);
 }catch(e){console.log('ABBRUCH',e);fail++}finally{await b.close();srv.close();console.log(`${pass} bestanden, ${fail} fehlgeschlagen`)}});
