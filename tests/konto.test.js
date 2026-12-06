/* Radpack-Test: konto – Aufruf: node tests/konto.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const os=require('os');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8784,async()=>{
 const b=await chromium.launch();const pg=await (await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})).newPage();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.route(/nominatim|komoot|amazonaws/,rt=>rt.abort());await pg.goto('http://localhost:8784/');
 // Ohne Anmeldung und ohne Reisen: nur die Anmeldeseite
 await pg.waitForSelector('#lpage #aEmail');
 chk('Erst anmelden: Anmeldemaske direkt als Seite',await pg.isVisible('#lpage #aPw')&&await pg.isVisible('#lpage .btn.primary')&&(await pg.textContent('#aTitle'))==='Anmelden'&&await pg.$eval('#mAuth',m=>m.hidden));
 chk('Erst anmelden: kein „Keine Reise“, keine Leiste, kein ✕',!(await pg.isVisible('#tName'))&&!(await pg.isVisible('.tabs'))&&!(await pg.isVisible('#lpage .xbtn')));
 chk('Erst anmelden: ohne langen Erklärtext',!/nur in diesem Browser/.test(await pg.textContent('#lpage')));
 await pg.click('#lpage [data-mode=signup]');chk('Konto anlegen auf derselben Seite',(await pg.textContent('#aTitle'))==='Konto anlegen'&&await pg.isVisible('#lpage #aPw2'));
 await pg.keyboard.press('Escape');chk('Escape schließt die Maske nicht',await pg.isVisible('#lpage #aEmail'));
 await pg.click('#lpage [data-mode=login]');
 // Reisen auf dem Gerät werden nie versteckt
 const trip={id:'k1',name:'K',start:'2027-07-09',days:[{type:'ride',from:'A',to:'B',km:50}],todos:[]};
 fs.writeFileSync(path.join(os.tmpdir(),'k.json'),JSON.stringify(trip));await pg.setInputFiles('#fileImp',path.join(os.tmpdir(),'k.json'));
 await pg.waitForFunction(()=>!document.documentElement.classList.contains('locked')&&S.trips.length===1&&!document.getElementById('lpage')&&document.querySelector('#mAuth #fAuth'));chk('Mit Reise auf dem Gerät: App normal',await pg.isVisible('.tabs')&&await pg.isVisible('#tName'));
 await pg.click('a[data-pg=acct]');await pg.waitForSelector('#pgAcct:not([hidden]) details.about');
 const vis=t=>pg.evaluate(t=>{const w=document.createTreeWalker(document.getElementById('pgAcct'),NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())if(n.textContent.includes(t)&&n.parentElement.checkVisibility())return true;return false},t);
 chk('Nicht angemeldet: kein Erklärtext',!(await vis('nur in diesem Browser')));
 chk('Anmelden-Knopf da',!!(await pg.$('#pgAcct [data-act=a-login]')));
 const sum=await pg.textContent('#pgAcct details.about summary');const V=await pg.evaluate(()=>VERSION);
 chk('Über die App: zu, nur der Titel',!(await pg.$eval('details.about',d=>d.open))&&sum.trim()==='Über die App'&&!(await vis('Version')),sum);
 chk('Dienste eingeklappt',!(await vis('Externe Dienste')));
 await pg.click('#pgAcct details.about summary');await pg.waitForFunction(()=>document.querySelector('details.about').open);
 chk('Aufgeklappt: Version, Dienste, Kartenquellen',(await vis(V))&&(await vis('Externe Dienste'))&&(await vis('Geological Survey')));
 await pg.click('#pgAcct [data-act=a-login]');await pg.waitForSelector('#mAuth:not([hidden]) #aEmail');
 chk('Anmelden-Blatt erklärt Browser/Cloud',/nur in diesem Browser.*Cloud/.test(await pg.textContent('#aBody')));
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
