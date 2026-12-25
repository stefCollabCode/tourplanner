/* Radpack-Test: mitfahrende (8.70) – unter „Mitfahrende“ sieht die Erstellerin, wer noch kein Konto hat bzw. die Mail nicht bestätigt hat
   Die Auskunft kommt aus Supabase (Funktion trip_member_status, supabase/schema.sql); hier wird die Antwort nachgebaut.
   Aufruf: node tests/mitfahrende.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8'),seed=require('./lib/seed.js');
const A={id:'u1',email:'anna@example.org'},B={id:'u2',email:'ben@example.org'};let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m)};
const trips={};seed.trips.forEach(t=>{trips[t.id]={id:t.id,data:t,version:1,owner:'u1'}});const T0=seed.trips[0].id;
const members=['ben@example.org','neu@example.org','offen@example.org','<b>x</b>@example.org'].map(e=>({trip_id:T0,email:e,created_at:new Date().toISOString(),invited_by:'u1'}));
const profiles={u1:{id:'u1',email:A.email,nick:'Anna',fig:{}},u2:{id:'u2',email:B.email,nick:'Ben',fig:{}}};
let mode='ok',calls=[];
const STAT=[{email:'ben@example.org',st:'ok'},{email:'neu@example.org',st:'none'},{email:'offen@example.org',st:'unconfirmed'},{email:'<b>x</b>@example.org',st:'<img src=x onerror=alert(1)>'}];
const db=s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e}),f=r=>q.filters.every(([k,v])=>r[k]===v);
 if(q.table==='rpc'&&q.fn==='trip_member_status'){calls.push(q.args.p_trip+'|'+(q.user&&q.user.id));
  if(mode==='missing')return out(null,{code:'PGRST202',message:'Could not find the function public.trip_member_status in the schema cache'});
  if(mode==='neterr')return out(null,{message:'TypeError: Failed to fetch'});
  if(mode==='junk')return out({email:'neu@example.org',st:'none'});
  return out(q.user&&q.user.id==='u1'?STAT:[])}
 if(q.table==='trips'&&q.op==='select')return out(Object.values(trips));if(q.table==='trip_members'&&q.op==='select')return out(members.filter(f));
 if(q.table==='profiles'&&q.op==='select')return out(Object.values(profiles));if(q.op==='update')return out([{version:2}]);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8792,async()=>{
 const b=await chromium.launch();const errs=[];
 const open=async(me,scheme)=>{const pg=await(await b.newContext({viewport:{width:390,height:844},colorScheme:scheme||'light'})).newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('dialog',d=>{errs.push('dialog '+d.message());d.dismiss()});
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(l=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}))}},me);
  await pg.goto('http://localhost:8792/');await pg.waitForFunction(()=>typeof cur==='function'&&cur()&&typeof USER!=='undefined'&&USER&&!USER.prov);return pg};
 const row=(pg,e)=>pg.evaluate(e=>{const li=[...document.querySelectorAll('#mBody .mlist li')].find(l=>l.textContent.includes(e));return li?(li.querySelector('.mst')||{}).textContent||'':null},e);
 const memOpen=async pg=>{await pg.evaluate(()=>memOpen());await pg.waitForFunction(()=>document.querySelectorAll('#mBody .mlist li').length>=4)};
 // 1: Erstellerin sieht den Stand
 let pg=await open(A);await pg.waitForFunction(id=>cur().id===id||(S.trips.find(t=>t.id===id)&&(S.active=id,render(),1)),T0);await memOpen(pg);
 ok(await row(pg,'neu@example.org')==='Eingeladen, noch kein Konto','ohne Konto: „Eingeladen, noch kein Konto“');
 ok(await row(pg,'offen@example.org')==='Konto angelegt, Mail noch nicht bestätigt','unbestätigt: „Konto angelegt, Mail noch nicht bestätigt“');
 ok(await row(pg,'ben@example.org')==='','bestätigtes Konto: keine Zeile');
 ok(await row(pg,'x</b>@example.org')==='','unbekannter Stand: keine Zeile');
 ok(await pg.evaluate(()=>!document.querySelector('#mBody img')&&!document.querySelector('#mBody .mlist b b')),'HTML in Adresse/Stand nur als Text');
 ok(calls.length===1&&calls[0]===T0+'|u1','Abfrage genau für diese Reise: '+calls.join());
 ok(await pg.evaluate(()=>[...document.querySelectorAll('#mBody .mst svg')].every(s=>s.getAttribute('aria-hidden')==='true')),'Symbol für VoiceOver ausgeblendet, Text wird vorgelesen');
 ok(await pg.evaluate(()=>{const c=getComputedStyle(document.querySelector('#mBody .mst'));return parseFloat(c.fontSize)>=11}),'Schrift ≥ 11 pt');
 // 2: Funktion fehlt (Skript noch nicht ausgeführt) oder Unsinn → keine Zeile, keine Fehlermeldung
 for(const m of ['missing','junk']){mode=m;await memOpen(pg);await pg.waitForTimeout(50);
  ok(await pg.evaluate(()=>!document.querySelector('#mBody .mst')&&!document.querySelector('#mBody .aerr')&&document.querySelectorAll('#mBody .mlist li').length===5),m+': Liste wie bisher, keine Zeile, kein Fehler')}
 // 3: Kein Netz → keine Zeile
 // (sbFetch weist ohne Netz ab wie ein Fehler; vorher gezeigte Zeilen dürfen nicht stehen bleiben)
 mode='ok';await memOpen(pg);await pg.waitForSelector('#mBody .mst');mode='neterr';await pg.evaluate(()=>memLoad());await pg.waitForFunction(()=>!document.querySelector('#mBody .mst'),null,{timeout:3000}).catch(()=>{});
 ok(await pg.evaluate(()=>!document.querySelector('#mBody .mst')),'kein Netz: keine (alte) Zeile');mode='ok';
 // 4: Dunkel: Kontrast der Zeile
 const pd=await open(A,'dark');await memOpen(pd);await pd.waitForSelector('#mBody .mst');
 const con=await pd.evaluate(()=>{const p=c=>c.match(/[\d.]+/g).map(Number),L=c=>{const [r,g,b]=p(c).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
  const el=document.querySelector('#mBody .mst');let n=el,bg;while(n){bg=getComputedStyle(n).backgroundColor;if(!/rgba\(0, 0, 0, 0\)|transparent/.test(bg))break;n=n.parentElement}
  const a=L(getComputedStyle(el).color),c=L(bg);return (Math.max(a,c)+.05)/(Math.min(a,c)+.05)});
 ok(con>=4.5,'Kontrast dunkel ≥ 4,5:1 ('+con.toFixed(2)+')');
 // 5: Mitfahrender sieht nichts davon und fragt nicht
 calls=[];const pb=await open(B);await pb.waitForFunction(id=>S.trips.some(t=>t.id===id),T0);await pb.evaluate(id=>{S.active=id;render()},T0);
 await pb.waitForFunction(()=>isMember(cur()));await memOpen(pb);
 ok(calls.length===0,'Mitfahrende fragen den Stand nicht ab');ok(await pb.evaluate(()=>!document.querySelector('#mBody .mst')),'Mitfahrende sehen keine Zeile');
 // 6: Version
 ok(await pg.evaluate(()=>/8\.70/.test(VERSION)),'Version 8.70');
 ok(/planer-8\.70/.test(fs.readFileSync(path.join(root,'sw.js'),'utf8')),'Cache planer-8.70');
 ok(!errs.length,'keine Skriptfehler '+errs.join(';'));console.log(pass+' bestanden, '+fail+' fehlgeschlagen');
 await b.close();srv.close();process.exit(fail?1:0)});
