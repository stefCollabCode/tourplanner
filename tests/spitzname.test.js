/* Radpack-Test: spitzname – Aufruf: node tests/spitzname.test.js (Playwright + Chromium nötig)
   Neues Gerät (leerer Speicher, z. B. App neu installiert): Spitznamen kommen erst nach den Reisen aus der Cloud
   und müssen trotzdem auf den Karten stehen, nicht der Teil der E-Mail-Adresse. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'anna@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const trip={id:'z1',name:'Ziel',start:iso(-10),persons:2,days:[{id:'d0',type:'ride',from:'A',to:'B',km:50},{id:'d1',type:'ride',from:'B',to:'C',km:40}],fin:{'anna@example.org':'Geschafft!','ben@example.org':'Pizza!'}};
const profiles={u1:{id:'u1',email:me.email,nick:'Speiche',fig:{j:'rosa'}},u2:{id:'u2',email:'ben@example.org',nick:'Bergziege',fig:{j:'gelb'}}};
let slow=true;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const db=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:'z1',data:trip,version:1,owner:'u1'}]);
 if(q.table==='trip_members'&&q.op==='select')return out([{trip_id:'z1',email:'ben@example.org',created_at:new Date().toISOString(),invited_by:'u1'}]);
 if(q.table==='profiles'&&q.op==='select'){if(slow)await wait(600);return out(Object.values(profiles))}
 if(q.op==='update')return out([{version:2}]);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8786,async()=>{
 const b=await chromium.launch();const errs=[];const pg=await (await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
 await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.addInitScript(l=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}))}},me);
 await pg.goto('http://localhost:8786/');
 await pg.waitForFunction(()=>S.trips.length===1&&document.querySelector('#rail .day.ziel'));
 const names=()=>pg.$$eval('#rail .day.ziel .arr b',x=>x.map(e=>e.textContent));
 await pg.waitForFunction(()=>PROF.u2&&PROF.u2.n==='Bergziege');
 await pg.waitForFunction(()=>[...document.querySelectorAll('#rail .day.ziel .arr b')].some(e=>e.textContent==='Bergziege'),null,{timeout:5000}).catch(()=>{});
 let n=await names();chk('Neues Gerät: Zielkarte zeigt Spitznamen, sobald die Profile da sind',n.includes('Speiche')&&n.includes('Bergziege'),n);
 chk('Kein Teil der E-Mail-Adresse auf der Zielkarte',!n.some(x=>x==='anna'||x==='ben'),n);
 await pg.reload();await pg.waitForFunction(()=>document.querySelector('#rail .day.ziel .arr b'));n=await names();
 await pg.waitForFunction(()=>USER&&[...document.querySelectorAll('#rail .day.ziel .arr b')].every(e=>e.textContent!=='Du'),null,{timeout:5000}).catch(()=>{});n=await names();
 chk('Nach Neuladen: Spitznamen, eigener Eintrag einmal und nicht als leeres „Du“',n.length===2&&n.includes('Speiche')&&n.includes('Bergziege'),n);
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
