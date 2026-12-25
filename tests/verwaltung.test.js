/* Radpack-Test: verwaltung (8.69) – neue Adressen lädt nur ein, wer Radpack verwaltet; die App zeigt die Ablehnung verständlich
   Die Regel selbst liegt in Supabase (Trigger members_check, supabase/schema.sql); hier wird die Antwort nachgebaut.
   Aufruf: node tests/verwaltung.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8'),seed=require('./lib/seed.js');
const me={id:'u1',email:'anna@example.org'};let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m)};
const trips={};seed.trips.forEach(t=>{trips[t.id]={id:t.id,data:t,version:1,owner:'u1'}});
const KNOWN=['ben@example.org','offen@example.org'];let members=[],inserts=[];
const profiles={u1:{id:'u1',email:me.email,nick:'Anna',fig:{}}};
const db=s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e}),f=r=>q.filters.every(([k,v])=>r[k]===v);
 if(q.table==='trips'&&q.op==='select')return out(Object.values(trips));if(q.table==='trip_members'&&q.op==='select')return out(members.filter(f));
 if(q.table==='trip_members'&&q.op==='insert'){inserts.push(q.payload.email);
  if(!KNOWN.includes(q.payload.email))return out(null,{code:'RPK01',message:'Diese Adresse kennt Radpack noch nicht. Neue Leute lädt nur ein, wer Radpack verwaltet.',details:null,hint:null});
  members.push(Object.assign({created_at:new Date().toISOString(),invited_by:'u1'},q.payload));return out(null)}
 if(q.table==='profiles'&&q.op==='select')return out(Object.values(profiles));if(q.op==='update')return out([{version:2}]);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8791,async()=>{
 const b=await chromium.launch();const errs=[];
 const pg=await(await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
 await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.addInitScript(l=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}))}},me);
 await pg.goto('http://localhost:8791/');await pg.waitForFunction(()=>typeof cur==='function'&&cur()&&typeof USER!=='undefined'&&USER&&!USER.prov);
 await pg.evaluate(()=>memOpen());await pg.waitForSelector('#mEmail');
 // 1: neue Adresse -> verständliche Ablehnung, Eingabe bleibt stehen
 await pg.fill('#mEmail','neu@example.org');await pg.click('#mBody .btn.primary');
 await pg.waitForSelector('#mBody .aerr');const t1=await pg.textContent('#mBody .aerr');
 ok(/kennt Radpack noch nicht/.test(t1)&&/zuerst zu einer eigenen Reise/.test(t1),'Ablehnung verständlich: '+t1);
 ok(await pg.inputValue('#mEmail')==='neu@example.org','Adresse bleibt im Feld');
 ok(!(await pg.textContent('#mBody .mlist')).includes('neu@example.org'),'nicht in der Liste');
 ok(await pg.isEnabled('#mBody .btn.primary'),'Knopf wieder bedienbar');
 // 2: bekannte Adresse -> eingeladen wie bisher
 await pg.fill('#mEmail','Ben@Example.org');await pg.click('#mBody .btn.primary');
 await pg.waitForSelector('#mBody .aok');
 ok(/ben@example\.org eingeladen/.test(await pg.textContent('#mBody .aok')),'bekannte Adresse eingeladen');
 ok((await pg.textContent('#mBody .mlist')).includes('ben@example.org'),'steht in der Liste');
 ok(!(await pg.locator('#mBody .aerr').count()),'keine Fehlermeldung mehr');
 ok(inserts.join()==='neu@example.org,ben@example.org','genau zwei Einfügeversuche, kleingeschrieben');
 // 3: Version
 ok(await pg.evaluate(()=>/8\.69/.test(VERSION)),'Version 8.69');
 ok(/planer-8\.69/.test(fs.readFileSync(path.join(root,'sw.js'),'utf8')),'Cache planer-8.69');
 ok(!errs.length,'keine Skriptfehler '+errs.join(';'));console.log(pass+' bestanden, '+fail+' fehlgeschlagen');
 await b.close();srv.close();process.exit(fail?1:0)});
