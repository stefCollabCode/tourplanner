/* Radpack-Test: blaetter – Aufruf: node tests/blaetter.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const os=require('os');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8'),seed=require('./lib/seed.js');
const me={id:'u1',email:'anna@example.org'};
const trips={},members=[{trip_id:'alpen27',email:'ben@example.org'},{trip_id:'alpen27',email:'cem@example.org'},{trip_id:'alpen27',email:'dora@example.org'},{trip_id:'elbe26',email:'anna@example.org'}];
seed.trips.forEach(t=>{trips[t.id]={id:t.id,data:t,version:1,owner:t.id==='elbe26'?'u2':'u1'}});
const profiles={u1:{id:'u1',email:me.email,nick:'Anna',fig:{j:'rosa',s:1,hc:'braun',hair:'zopf',beard:'',head:'cap',gl:1}},u2:{id:'u2',email:'ben@example.org',nick:'Bergziege',fig:{j:'gelb',s:0,hc:'blond',hair:'kurz',beard:'bart',head:'helm',gl:1}},
 u3:{id:'u3',email:'cem@example.org',nick:'Cem',fig:{j:'bergblau',s:3,hc:'schwarz',hair:'kurz',beard:'voll',head:'ohne',gl:0}},u4:{id:'u4',email:'dora@example.org',fig:{j:'gruen',s:2,hc:'rot',hair:'zopf',beard:'',head:'helm',gl:0}}};
const db=s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e}),f=r=>q.filters.every(([k,v])=>r[k]===v);
 if(q.table==='trips'&&q.op==='select')return out(Object.values(trips));if(q.table==='trip_members'&&q.op==='select')return out(members.filter(f));
 if(q.table==='profiles'&&q.op==='select')return out(Object.values(profiles));if(q.op==='update')return out([{version:2}]);return out(null)};
const auth=()=>JSON.stringify({user:me});
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8785,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 let dlg=null;pg.on('dialog',d=>{dlg=d.message();d.dismiss()});
 await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',auth);await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.addInitScript(l=>{localStorage.setItem('fake-sb-session',JSON.stringify({user:l}))},me);
 await pg.goto('http://localhost:8785/');await pg.waitForTimeout(1500);await pg.evaluate(()=>{S.active='alpen27';render()});
 const cdp=await ctx.newCDPSession(pg);
 const drag=async(sel,dist,slow)=>{const r=await pg.locator(sel).first().boundingBox();const x=r.x+r.width/2,y=r.y+r.height/2;const tp=(type,yy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:yy}]});
  await tp('touchStart',y);const n=10;for(let k=1;k<=n;k++){await tp('touchMove',y+dist*k/n);await pg.waitForTimeout(slow?60:12)}await tp('touchEnd');await pg.waitForTimeout(450)};
 const open=id=>pg.evaluate(id=>!document.getElementById(id).hidden,id);
 // Reise-Blatt
 await pg.click('.tabs a[data-pg=trips]');await pg.waitForTimeout(400);await pg.click('.trow.on .more');await pg.waitForTimeout(300);
 chk('✕ unsichtbar',await pg.evaluate(()=>{const r=document.querySelector('#mTrip .xbtn').getBoundingClientRect();return r.width<=1&&r.height<=1}));
 chk('Griff sichtbar',(await pg.locator('#mTrip .grab').boundingBox()).height>=20);
 await pg.screenshot({path:path.join(os.tmpdir(),'5-blatt-griff.png')});
 await drag('#mTrip .grab',40,true);chk('kurz und langsam gezogen: bleibt offen',await open('mTrip'));
 chk('springt zurück',await pg.evaluate(()=>document.querySelector('#mTrip>form').style.transform==='')) ;
 await drag('#mTrip .grab',260);chk('weit gezogen: zu',!(await open('mTrip')));
 await pg.click('.trow.on .more');await pg.waitForTimeout(300);await drag('#mTrip .dlg-head h3',260);chk('am Titel gezogen: zu',!(await open('mTrip')));
 await pg.click('.trow.on .more');await pg.waitForTimeout(300);await pg.tap('#mTrip .grab');await pg.waitForTimeout(400);chk('Griff antippen: zu',!(await open('mTrip')));
 await pg.click('.trow.on .more');await pg.waitForTimeout(300);await pg.mouse.click(200,40);await pg.waitForTimeout(300);chk('daneben tippen: zu',!(await open('mTrip')));
 // Tag mit ungespeicherter Änderung
 await pg.click('.tabs a[data-go=tour]');await pg.waitForTimeout(300);await pg.click('#rail .day.ride');await pg.waitForTimeout(300);await pg.fill('#dTo','Irgendwo');
 await drag('#mDay .grab',300);chk('Rückfrage mit Speichern',!!await pg.$('#mAsk [data-v=save]')&&!!await pg.$('#mAsk [data-v=drop]'));
 await pg.screenshot({path:path.join(os.tmpdir(),'7-rueckfrage.png')});
 await pg.click('#mAsk [data-v=back]');await pg.waitForTimeout(200);chk('Weiter bearbeiten: bleibt offen, Eingabe da',await open('mDay')&&(await pg.inputValue('#dTo'))==='Irgendwo'&&await pg.evaluate(()=>document.querySelector('#mDay>form').style.transform===''));
 await drag('#mDay .grab',300);await pg.click('#mAsk [data-v=save]');await pg.waitForTimeout(300);chk('Speichern: zu und gespeichert',!(await open('mDay'))&&await pg.evaluate(()=>cur().days[0].to)==='Irgendwo');
 await pg.click('#rail .day.ride');await pg.waitForTimeout(300);await pg.fill('#dTo','Nirgends');await pg.keyboard.press('Escape');await pg.waitForTimeout(200);chk('Escape fragt auch',!!await pg.$('#mAsk'));
 await pg.keyboard.press('Escape');chk('Escape schließt nur Rückfrage',!(await pg.$('#mAsk'))&&await open('mDay'));
 await pg.keyboard.press('Escape');await pg.click('#mAsk [data-v=drop]');await pg.waitForTimeout(300);chk('Verwerfen: zu, nicht gespeichert',!(await open('mDay'))&&await pg.evaluate(()=>cur().days[0].to)==='Irgendwo');
 chk('Titel Radpack',(await pg.title())==='Radpack');
 // Konto-Blätter
 await pg.click('.tabs a[data-pg=acct]');await pg.waitForTimeout(300);await pg.click('.row[data-act="fig"]');await pg.waitForTimeout(300);await drag('#mFig .grab',300);chk('Profil-Blatt: zu',!(await open('mFig')));
 // Tastatur
 await pg.click('.row[data-act="fig"]');await pg.waitForTimeout(300);await pg.keyboard.press('Escape');chk('Escape schließt',!(await open('mFig')));
 // Griff nie unter der Statusleiste: langes Blatt bleibt unter der (nachgestellten) iPhone-Statusleiste von 59 px
 await pg.click('.tabs a[data-go=tour]');await pg.waitForTimeout(200);
 for(const st of [0,59]){await pg.evaluate(st=>document.documentElement.style.setProperty('--safet',st+'px'),st);await pg.evaluate(()=>dayOpen(0));await pg.waitForSelector('#mDay:not([hidden]) #dTo');
  const r=await pg.evaluate(()=>{const f=document.querySelector('#mDay>form').getBoundingClientRect(),g=document.querySelector('#mDay .grab').getBoundingClientRect();return {f:f.top,g:g.top,gh:g.height,full:document.querySelector('#mDay .dlg-body').scrollHeight>document.querySelector('#mDay .dlg-body').clientHeight}});
  chk(`Statusleiste ${st} px: Blatt und Griff darunter (+14 px), Griff 30 px hoch`,r.full&&r.f>=st+13.5&&r.g>=st+13.5&&r.gh>=30,r);
  await pg.evaluate(()=>{closeM('mDay');D=null})}
 await pg.evaluate(()=>document.documentElement.style.removeProperty('--safet'));
 chk('Keine Skriptfehler',!errs.length,errs);
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
