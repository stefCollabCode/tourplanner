/* Radpack-Test: einladungen – Aufruf: node tests/einladungen.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const os=require('os');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8'),seed=require('./lib/seed.js');
const me={id:'u1',email:'anna@example.org'};let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m)};
const trips={};seed.trips.forEach(t=>{trips[t.id]={id:t.id,data:t,version:1,owner:t.id==='elbe26'?'u2':'u1'}});
let members=[];
const profiles={u1:{id:'u1',email:me.email,nick:'Anna',fig:{j:'rosa'}},u2:{id:'u2',email:'ben@example.org',nick:'Bergziege',fig:{j:'gelb'}}};
const db=s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e}),f=r=>q.filters.every(([k,v])=>r[k]===v);
 if(q.table==='trips'&&q.op==='select')return out(Object.values(trips));if(q.table==='trip_members'&&q.op==='select')return out(members.filter(f));
 if(q.table==='profiles'&&q.op==='select')return out(Object.values(profiles));if(q.op==='update')return out([{version:2}]);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8772,async()=>{
 const b=await chromium.launch();const errs=[];
 const ctx=await b.newContext({viewport:{width:390,height:844}});const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
 await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.addInitScript(l=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}))}},me);
 const old=new Date(Date.now()-30*864e5).toISOString(),now=new Date().toISOString();
 // 1: alte Einladung auf neuem Gerät -> nicht neu
 members=[{trip_id:'elbe26',email:me.email,created_at:old,invited_by:'u2'}];
 await pg.goto('http://localhost:8772/');await pg.waitForTimeout(1800);
 ok(await pg.isHidden('#nDot'),'alte Einladung: kein Punkt');
 ok(!/eingeladen/.test(await pg.textContent('#toast')),'alte Einladung: keine Meldung');
 // 2: neue Einladung zu weiterer Reise (wir tun so, als gehöre gran26 u2)
 const gid=Object.keys(trips).find(k=>k!=='elbe26'&&trips[k].owner==='u1');trips[gid].owner='u2';
 members.push({trip_id:gid,email:me.email,created_at:now,invited_by:'u2'});
 await pg.evaluate(()=>cloudNow());await pg.waitForTimeout(1500);
 ok(/Bergziege hat dich zu „.*“ eingeladen/.test(await pg.textContent('#toast')),'Meldung: '+await pg.textContent('#toast'));
 ok(await pg.isVisible('#nDot'),'Punkt am Reisen-Tab');
 await pg.click('.tabs a[data-pg=trips]');await pg.waitForTimeout(300);
 ok(await pg.locator(`.trow[data-id="${gid}"] .chip.new`).count()===1,'Karte trägt „Neu“');
 ok(await pg.locator('.chip.new').count()===1,'nur eine Karte „Neu“');
 await pg.screenshot({path:path.join(os.tmpdir(),'app-neu.png')});
 // 3: erneuter Abgleich -> keine zweite Meldung
 await pg.evaluate(()=>{document.getElementById('toast').textContent=''});await pg.evaluate(()=>cloudNow());await pg.waitForTimeout(1500);
 ok(!/eingeladen/.test(await pg.textContent('#toast')),'keine doppelte Meldung');
 // 4: Karte öffnen -> gesehen
 await pg.click(`.trow[data-id="${gid}"] b span`);await pg.waitForTimeout(300);
 ok(await pg.isHidden('#nDot'),'nach Öffnen: Punkt weg');
 await pg.reload();await pg.waitForTimeout(1800);await pg.click('.tabs a[data-pg=trips]');await pg.waitForTimeout(300);
 ok(await pg.locator('.chip.new').count()===0&&await pg.isHidden('#nDot'),'nach Neuladen: bleibt gesehen');
 ok(!errs.length,'keine Skriptfehler '+errs.join(';'));console.log(pass+' bestanden, '+fail+' fehlgeschlagen');
 await b.close();srv.close()});
