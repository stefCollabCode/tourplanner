/* Radpack-Test: entwurf – Eingaben im offenen Tag-Blatt überstehen das Beenden der App (8.51)
   Aufruf: node tests/entwurf.test.js (Playwright + Chromium nötig). Ohne Anmeldung, Reise nur auf dem Gerät. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const LSK='bikepacking-planer-v2',DK=LSK+'-draft';
const trip={id:'t1',name:'Alpen',start:'2027-06-01',persons:2,days:[{id:'d1',type:'ride',from:'Füssen',to:'Landeck',km:72,acc:{}},{id:'d2',type:'ride',from:'Landeck',to:'Meran',km:95,acc:{}},{id:'d3',type:'rest',from:'Meran',to:'Meran',acc:{}}]};
let pass=0,fail=0;const chk=(m,c,x)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m+(c?'':' '+JSON.stringify(x)))};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8792,async()=>{
 const b=await chromium.launch();try{
 const ctx=await b.newContext({viewport:{width:390,height:844}});await ctx.exposeFunction('__sb',()=>JSON.stringify({data:[],error:null}));await ctx.exposeFunction('__auth',()=>'{}');
 await ctx.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await ctx.route(/nominatim|amazonaws|komoot|booking|airbnb|google/,rt=>rt.abort());
 await ctx.addInitScript(([trip,LSK])=>{if(!localStorage.getItem('seeded')){localStorage.clear();localStorage.setItem('seeded',1);localStorage.setItem(LSK,JSON.stringify({trips:[trip],active:'t1',sync:{}}))}},[trip,LSK]);
 const errs=[];const open=async()=>{const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('dialog',d=>d.dismiss());await pg.goto('http://localhost:8792/');await pg.waitForFunction(()=>typeof S!=='undefined'&&cur());await pg.waitForTimeout(300);return pg};
 const shut=pg=>pg.close({runBeforeUnload:true});
 const draft=pg=>pg.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),DK);
 const sheet=pg=>pg.evaluate(()=>!document.getElementById('mDay').hidden&&D&&D.i);
 const setLS=(pg,v)=>pg.evaluate(([k,v])=>v?localStorage.setItem(k,JSON.stringify(v)):localStorage.removeItem(k),[DK,v]);

 /* 1: tippen, App „beendet“, neu geöffnet */
 let pg=await open();await pg.evaluate(()=>dayOpen(1));chk('Nur geöffnet, nichts geändert: kein Entwurf',!(await draft(pg)));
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
 await pg.evaluate(()=>dayOpen(0));await pg.fill('#dFrom','Reutte');await pg.waitForFunction(k=>!!localStorage.getItem(k),DK);
 await pg.evaluate(()=>{dayCancel()});await pg.click('#mAsk [data-v=drop]');await pg.waitForFunction(()=>document.getElementById('mDay').hidden);
 chk('Verwerfen: Entwurf gelöscht, Reise unverändert',!(await draft(pg))&&await pg.evaluate(()=>cur().days[0].from)==='Füssen');
 /* 4: sofort nach dem Tippen beendet (vor der Wartezeit) – gesichert beim Verlassen der Seite */
 await pg.evaluate(()=>dayOpen(0));await pg.fill('#dKm','80');await shut(pg);pg=await open();await pg.waitForFunction(()=>!document.getElementById('mDay').hidden,null,{timeout:5000}).catch(()=>{});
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
 chk('Keine Skriptfehler',!errs.length,errs);
 }catch(e){console.log('ABBRUCH',e);fail++}finally{await b.close();srv.close();console.log(`${pass} bestanden, ${fail} fehlgeschlagen`)}});
