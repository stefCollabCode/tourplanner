/* Radpack-Test: ruhetage – Aufruf: node tests/ruhetage.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const os=require('os');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8769,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const pg=await b.newPage({viewport:{width:900,height:900}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));let dlg=[];pg.dialogAnswer=true;pg.on('dialog',d=>{dlg.push(d.message());pg.dialogAnswer?d.accept():d.dismiss()});
 // Höhendaten-Kachel (Terrarium-Format) im Browser erzeugen
 await pg.goto('about:blank');const tile=Buffer.from((await pg.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),im=x.createImageData(256,256);
  for(let i=0;i<65536;i++){const h=800+600*Math.sin(i%256/30)*Math.cos(i/256/25)+32768;im.data[i*4]=h>>8;im.data[i*4+1]=h&255;im.data[i*4+2]=0;im.data[i*4+3]=255}x.putImageData(im,0,0);return c.toDataURL('image/png')})).split(',')[1],'base64');
 let tiles=0;await pg.route(/amazonaws/,rt=>{tiles++;rt.fulfill({contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:tile})});
 await pg.route(/nominatim|komoot|supabase\.co/,rt=>rt.abort());
 await pg.goto('http://localhost:8769/');
 const ll=(a,b)=>[[a,b],[a+.05,b+.05],[a+.1,b+.08]];
 const trip={id:'tr1',name:'Test',start:'2027-06-01',days:[
  {id:'d0',type:'ride',from:'A',to:'B',km:40,ll:ll(47,11),sLat:47,sLng:11,eLat:47.1,eLng:11.08,acc:{name:'H1',status:'gebucht'}},
  {id:'d1',type:'ride',from:'B',to:'C',km:50,ll:ll(47.1,11.08),sLat:47.1,sLng:11.08,eLat:47.2,eLng:11.16,acc:{name:'H2',status:'offen'}},
  {id:'d2',type:'ride',from:'C',to:'D',km:45,ll:ll(47.2,11.16),sLat:47.2,sLng:11.16,eLat:47.3,eLng:11.24,acc:{name:'H3',status:'gebucht'}},
  {id:'d3',type:'ride',from:'D',to:'E',km:30,ll:ll(47.3,11.24),sLat:47.3,sLng:11.24,eLat:47.4,eLng:11.3}],todos:[]};
 fs.writeFileSync(path.join(os.tmpdir(),'rt.json'),JSON.stringify(trip));await pg.setInputFiles('#fileImp',path.join(os.tmpdir(),'rt.json'));
 await pg.waitForFunction(()=>document.querySelector('#route canvas.relief.on'),null,{timeout:15000}).catch(()=>{});
 chk('Relief wird gezeichnet',await pg.evaluate(()=>!!document.querySelector('#route canvas.relief.on')),tiles);
 for(const w of [700,500,880,620,760]){await pg.setViewportSize({width:w,height:900});await pg.waitForTimeout(900)}
 await pg.emulateMedia({colorScheme:'dark'});await pg.waitForTimeout(900);
 chk('Relief-Zwischenspeicher höchstens 3 Bilder',await pg.evaluate(()=>Object.keys(RELIEF).filter(k=>!k.endsWith('-busy')).length<=3),await pg.evaluate(()=>Object.keys(RELIEF)));
 await pg.emulateMedia({colorScheme:'light'});await pg.setViewportSize({width:900,height:900});await pg.waitForTimeout(600);
 // Escape ohne Änderung: schließt ohne Nachfrage
 const openDay=async i=>{await pg.evaluate(i=>dayOpen(i),i);await pg.waitForSelector('#mDay:not([hidden])')};
 dlg=[];await openDay(1);await pg.keyboard.press('Escape');chk('Escape ohne Änderung: schließt ohne Nachfrage',await pg.$eval('#mDay',m=>m.hidden)&&!dlg.length,dlg);
 // Escape mit Änderung: Nachfrage, Abbrechen = bleibt offen
 await openDay(1);await pg.fill('#dTo','Neues Ziel');await pg.keyboard.press('Escape');const askd=!!await pg.$('#mAsk');await pg.click('#mAsk [data-v=back]');
 chk('Escape mit Änderung: Nachfrage, Fenster bleibt offen',askd&&!(await pg.$eval('#mDay',m=>m.hidden))&&(await pg.inputValue('#dTo'))==='Neues Ziel',dlg);
 await pg.click('#mDay [data-act="d-cancel"].ghost:not([aria-label])');await pg.click('#mAsk [data-v=drop]');chk('Verwerfen bestätigt: geschlossen, nichts gespeichert',await pg.$eval('#mDay',m=>m.hidden)&&(await pg.evaluate(()=>cur().days[1].to))==='C');
 // Assistent
 dlg=[];await pg.click('.tabs a[data-pg=trips]');await pg.click('.trow.on .more');await pg.click('[data-act="ts-edit"]');await pg.fill('#wNotes','x');await pg.keyboard.press('Escape');const askw=!!await pg.$('#mAsk');await pg.click('#mAsk [data-v=back]');
 chk('Assistent: Nachfrage bei Änderung',askw&&!(await pg.$eval('#mWiz',m=>m.hidden)));await pg.keyboard.press('Escape');await pg.click('#mAsk [data-v=drop]');await pg.click('.tabs a[data-go=tour]');
 // ↑ im Tag-Fenster: gebuchte Nacht verschiebt sich
 await openDay(2);await pg.click('#mDay [data-act="d-up"]');await pg.waitForTimeout(300);
 chk('↑ verschiebt gebuchte Nacht → Warnung',/anderes Datum/.test(await pg.textContent('#toast')),await pg.textContent('#toast'));
 await pg.evaluate(()=>dayCancel());
 // Tag löschen: Warnung vorab und danach
 dlg=[];await openDay(0);await pg.click('#mDay [data-act="d-del"]');await pg.waitForTimeout(300);
 chk('Löschen: Warnung im Bestätigungsdialog',/Achtung: Danach liegen 1 gebuchte/.test(dlg[0]||''),dlg);chk('Löschen: Warnung danach',/anderes Datum/.test(await pg.textContent('#toast')),await pg.textContent('#toast'));
 // Startdatum im Assistenten ändern
 await pg.click('.tabs a[data-pg=trips]');await pg.click('.trow.on .more');await pg.click('[data-act="ts-edit"]');await pg.fill('#wStart','2027-06-03');await pg.click('#wSave');await pg.waitForTimeout(300);await pg.click('.tabs a[data-go=tour]');
 chk('Startdatum geändert → Warnung',/anderes Datum/.test(await pg.textContent('#toast')),await pg.textContent('#toast'));
 // Ziehen (bisheriger Weg) weiterhin mit Warnung
 await pg.evaluate(()=>moveDay(cur(),1,0));chk('Ziehen: Warnung wie bisher',/anderes Datum|verschoben/.test(await pg.textContent('#toast')));
 await pg.click('.tabs a[data-pg=acct]');chk('Konto nennt externe Dienste',/Nominatim/.test(await pg.textContent('#pgAcct')));
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
