/* Radpack-Test: fokus – Aufruf: node tests/fokus.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const os=require('os');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8783,async()=>{
 const b=await chromium.launch();const pg=await (await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})).newPage();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.route(/nominatim|komoot|amazonaws|supabase/,rt=>rt.abort());await pg.goto('http://localhost:8783/');await pg.waitForTimeout(600);
 const trip={id:'f1',name:'F',start:'2027-07-09',days:[{type:'travel',from:'M',to:'G'},{type:'ride',from:'G',to:'I',km:50},{type:'ride',from:'I',to:'N',km:40}],todos:[]};
 fs.writeFileSync(path.join(os.tmpdir(),'f.json'),JSON.stringify(trip));await pg.setInputFiles('#fileImp',path.join(os.tmpdir(),'f.json'));await pg.waitForTimeout(300);
 const foc=()=>pg.evaluate(()=>document.activeElement.tagName+'#'+document.activeElement.id);
 await pg.click('#rail .day.ride');await pg.waitForTimeout(150);{const f=await foc();chk('Etappe: Fokus auf Überschrift',f==='H3#dTitle',f)};await pg.locator('[data-act=d-cancel]').first().dispatchEvent('click');
 await pg.click('#naechte .xrow');await pg.waitForTimeout(150);{const f=await foc();chk('Anreise: Fokus auf Überschrift',f==='H3#dTitle',f)};await pg.locator('[data-act=d-cancel]').first().dispatchEvent('click');
 await pg.click('#naechte .nrow:not(.xrow) >> nth=1');await pg.waitForTimeout(150);{const f=await foc();chk('Nacht: Fokus auf Überschrift',f==='H3#dTitle',f)};await pg.keyboard.press('Escape');
 chk('Escape schließt',await pg.evaluate(()=>document.getElementById('mDay').hidden));
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
