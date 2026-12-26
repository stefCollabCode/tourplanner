/* Radpack-Test: verlauf – Frühere Stände zurückholen (8.68). Aufruf: node tests/verlauf.test.js (Playwright + Chromium nötig)
   Nachgebaute Datenbank mit Verlauf wie in supabase/schema.sql (Trigger trips_history_save: Bündelung je Person, Löschstand mit Mitgliedern)
   und den Funktionen trip_restore/trip_undelete (Prüfungen wie im SQL; die echten SQL-Regeln testet verlauf/wiederherstellen-lokal-test.sh). */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const A={id:'u1',email:'a@example.org'},B={id:'u2',email:'b@example.org'},C={id:'u3',email:'c@example.org'};
let trips={},members=[],hist=[],hid=0,noRpc=false;const profiles={u1:{id:'u1',email:A.email,nick:'Speiche',fig:{}},u2:{id:'u2',email:B.email,nick:'Kette',fig:{}},u3:{id:'u3',email:C.email,nick:'Fremd',fig:{}}};
const cp=x=>JSON.parse(JSON.stringify(x)),now=()=>new Date().toISOString();
const isMem=(u,id)=>u&&trips[id]&&(trips[id].owner===u.id||members.some(m=>m.trip_id===id&&m.email===u.email));
const f=(q,row)=>q.filters.every(([k,v])=>row[k]===v);
/* Verlauf wie der Trigger: vor Änderung/Löschung alten Stand sichern; gleiche Person direkt hintereinander → gebündelt */
function save(t,op,u){const last=hist.filter(h=>h.trip_id===t.id).pop();
 if(op==='update'&&last&&last.op==='update'&&last.saved_by===u.id)return;
 hist.push({hid:++hid,trip_id:t.id,owner:t.owner,data:cp(t.data),version:t.version,op,members:op==='delete'?members.filter(m=>m.trip_id===t.id).map(m=>m.email).sort():null,saved_at:now(),saved_by:u.id})}
const histVisible=(u,h)=>h.owner===u.id||(isMem(u,h.trip_id)&&trips[h.trip_id].owner===h.owner);
const err=(m,code='P0001')=>({code,message:m});
const db=s=>{const q=JSON.parse(s),u=q.user,out=(data,error=null)=>JSON.stringify({data,error});if(!u)return out(null,{code:'42501',message:'permission denied'});
 if(q.table==='rpc'){if(noRpc)return out(null,{code:'PGRST202',message:'Could not find the function public.'+q.fn+' in the schema cache'});
  if(q.fn==='trip_restore'){const h=hist.find(x=>x.hid===q.args.p_hid);if(!h)return out(null,err('Stand nicht gefunden'));const t=trips[h.trip_id];
   if(!t||t.owner!==u.id||h.owner!==t.owner)return out(null,err('Nur wer die Reise erstellt hat, kann einen früheren Stand zurückholen'));
   if(t.version!==q.args.p_version)return out(null,err('Die Reise wurde inzwischen geändert. Bitte erneut versuchen.'));
   hist.push({hid:++hid,trip_id:t.id,owner:t.owner,data:cp(t.data),version:t.version,op:'update',members:null,saved_at:now(),saved_by:u.id});
   t.data=cp(h.data);t.version++;return out(t.version)}
  if(q.fn==='trip_undelete'){const h=hist.find(x=>x.hid===q.args.p_hid&&x.op==='delete');if(!h||h.owner!==u.id)return out(null,err('Nur wer die Reise erstellt hat, kann sie zurückholen'));
   if(trips[h.trip_id])return out(null,err('Die Reise gibt es schon wieder'));trips[h.trip_id]={id:h.trip_id,data:cp(h.data),version:1,owner:u.id};
   (h.members||[]).filter(e=>e!==u.email).forEach(e=>members.push({trip_id:h.trip_id,email:e}));return out(1)}}
 if(q.table==='trips_history'&&q.op==='select'){const R=hist.filter(h=>histVisible(u,h)&&f(q,h)).sort((x,y)=>y.hid-x.hid);
  return out(R.map(h=>/name:data->>name/.test(q.cols||'')?{hid:h.hid,trip_id:h.trip_id,saved_at:h.saved_at,members:h.members,name:h.data.name}:cp(h)))}
 if(q.table==='trips'){
  if(q.op==='select')return out(Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t)).map(cp));
  if(q.op==='insert'){const p=q.payload;if(trips[p.id])return out(null,{code:'23505',message:'duplicate key'});trips[p.id]={id:p.id,data:p.data,version:1,owner:u.id};const r={version:1,owner:u.id};return out(q.single?r:[r])}
  if(q.op==='update'){const r=Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t));r.forEach(t=>{if(JSON.stringify(t.data)!==JSON.stringify(q.payload.data))save(t,'update',u);t.data=q.payload.data;t.version++});return out(r.map(t=>({version:t.version})))}
  if(q.op==='delete'){Object.values(trips).filter(t=>t.owner===u.id&&f(q,t)).forEach(t=>{save(t,'delete',u);delete trips[t.id];members=members.filter(m=>m.trip_id!==t.id)});return out(null)}}
 if(q.table==='trip_members'){
  if(q.op==='select')return out(members.filter(m=>isMem(u,m.trip_id)&&f(q,m)).map(m=>({trip_id:m.trip_id,email:m.email})));
  if(q.op==='insert'){const p=q.payload;if(!trips[p.trip_id]||trips[p.trip_id].owner!==u.id)return out(null,{code:'42501',message:'rls'});members.push({trip_id:p.trip_id,email:p.email});return out(null)}
  if(q.op==='delete'){members=members.filter(m=>!(f(q,m)&&(trips[m.trip_id]?.owner===u.id||m.email===u.email)));return out(null)}}
 if(q.table==='profiles'){if(q.op==='select')return out(Object.values(profiles).filter(p=>p.id===u.id||Object.values(trips).some(t=>isMem(u,t.id)&&(t.owner===p.id||members.some(m=>m.trip_id===t.id&&m.email===p.email)))).map(cp));return out(null)}
 if(q.table==='packs'&&q.op==='select')return out([]);
 return out(null)};
const D=(id,from,to,km)=>({id,type:'ride',from,to,km});
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8794,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const dev=async who=>{const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const pg=await ctx.newPage();pg.errs=[];pg.on('pageerror',e=>pg.errs.push(e.message));pg.on('dialog',d=>d.accept());
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>JSON.stringify({user:who}));await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));
  await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());await pg.addInitScript(l=>{if(!localStorage.getItem('fake-sb-session'))localStorage.setItem('fake-sb-session',JSON.stringify({user:l}))},who);
  await pg.goto('http://localhost:8794/');await pg.waitForFunction(()=>USER&&AUTHOK&&CST==='ok');
  await pg.waitForFunction(()=>{const s=document.getElementById('spl');return !s||!s.isConnected||s.hidden||getComputedStyle(s).display==='none'},null,{timeout:10000}).catch(()=>{});return pg};
 const sync=pg=>pg.evaluate(()=>new Promise(r=>{cloudNow();cq(()=>r())}));
 const toast=pg=>pg.evaluate(()=>document.getElementById('toast').textContent);
 const menuRows=(pg,id)=>pg.evaluate(id=>{tsOpen(id);const L=[...document.querySelectorAll('#tsBody .row')].map(r=>r.textContent.trim());closeM('mTrip');return L},id);
 trips.t1={id:'t1',version:1,owner:'u1',data:{id:'t1',name:'Ostsee',start:'2027-06-01',persons:2,notes:'',days:[D('d1','Hamburg','Lübeck',72),D('d2','Lübeck','Wismar',64),D('d3','Wismar','Rostock',68)]}};
 members.push({trip_id:'t1',email:B.email});
 const pa=await dev(A),pb=await dev(B);
 await pa.waitForFunction(()=>S.trips.some(t=>t.id==='t1'));await pb.waitForFunction(()=>S.trips.some(t=>t.id==='t1'));

 // Anmeldeseite: neue Beschriftung (8.68)
 {const src=fs.readFileSync(path.join(root,'index.html'),'utf8');chk('Anmelden: „Eingeladen? Konto anlegen“ statt „Neu hier?“',/Eingeladen\? Konto anlegen/.test(src)&&!/Neu hier\?/.test(src))}

 // Menü: nur die Erstellerin hat „Frühere Stände“
 chk('Reise-Menü der Erstellerin hat „Frühere Stände“',(await menuRows(pa,'t1')).some(x=>/Frühere Stände/.test(x)));
 chk('Reise-Menü der Mitfahrenden ohne „Frühere Stände“',!(await menuRows(pb,'t1')).some(x=>/Frühere Stände/.test(x)));

 // B löscht versehentlich eine Etappe
 await pb.evaluate(()=>{const t=S.trips.find(x=>x.id==='t1');t.days=t.days.filter(d=>d.id!=='d2');save()});await sync(pb);
 chk('Cloud: Etappe gelöscht, Verlauf hat den Stand davor',trips.t1.data.days.length===2&&hist.length===1&&hist[0].data.days.length===3,{d:trips.t1.data.days.length,h:hist.length});
 await sync(pa);chk('Gerät der Erstellerin: Etappe weg',await pa.evaluate(()=>S.trips.find(x=>x.id==='t1').days.length)===2);

 // Liste
 await pa.evaluate(()=>{tsOpen('t1')});await pa.click('#tsBody [data-act=ts-hist]');await pa.waitForSelector('#mHist:not([hidden]) [data-act=h-pick]');
 const lst=await pa.$$eval('#hBody .row',R=>R.map(r=>r.textContent.replace(/\s+/g,' ').trim()));
 chk('Liste ohne Knöpfe „Zurückholen“ unten',await pa.evaluate(()=>getComputedStyle(document.getElementById('hFoot')).display==='none'));
 chk('Liste: „Jetzt“ zuerst',/^Jetzt/.test(lst[0]),lst);
 chk('Liste: wer und was danach – „geändert von Kette: Etappe Lübeck → Wismar gelöscht“',/danach geändert von Kette:\s*Etappe Lübeck → Wismar gelöscht/.test(lst[1]||''),lst);
 chk('Liste: Zeit „Heute, HH:MM“',/^Heute, \d\d:\d\d/.test((lst[1]||'').trim()),lst);
 const rowH=await pa.$eval('#hBody [data-act=h-pick]',e=>e.getBoundingClientRect().height);chk('Zeile ≥ 44 pt',rowH>=44,rowH);

 // Rückfrage
 await pa.click('#hBody [data-act=h-pick][data-i="0"]');await pa.waitForSelector('#hFoot:not([hidden])');
 const ask=await pa.evaluate(()=>({t:document.getElementById('hTitle').textContent,b:document.getElementById('hBody').textContent,go:document.querySelector('#hFoot .btn.primary').textContent}));
 chk('Rückfrage: Titel „Stand von … zurückholen?“',/^Stand von heute, \d\d:\d\d zurückholen\?$/.test(ask.t),ask.t);
 chk('Rückfrage: „Etappe Lübeck → Wismar kommt zurück“',/Etappe Lübeck → Wismar kommt zurück/.test(ask.b),ask.b);
 chk('Rückfrage nennt, dass auch Häkchen/Fahrkarten/gefahrene Touren zurückgehen und gesichert wird',/Häkchen, Fahrkarten und gefahrene Touren/.test(ask.b)&&/vorher gesichert/.test(ask.b));
 chk('Knopf heißt „Zurückholen“',ask.go==='Zurückholen');
 await pa.click('#hFoot [data-act=h-back]');chk('Abbrechen führt zurück zur Liste (Knöpfe unsichtbar)',await pa.evaluate(()=>!document.getElementById('mHist').hidden&&getComputedStyle(document.getElementById('hFoot')).display==='none'&&document.getElementById('hTitle').textContent==='Frühere Stände'));
 chk('Abbrechen ändert nichts',trips.t1.data.days.length===2);

 // B hat eine noch nicht hochgeladene Eingabe (z. B. ohne Netz): Name geändert, nur auf dem Gerät
 await pb.evaluate(()=>{const t=S.trips.find(x=>x.id==='t1');t.notes='Fähre buchen';saveLocal()});

 // Zurückholen
 const v0=trips.t1.version,h0=hist.length;
 await pa.click('#hBody [data-act=h-pick][data-i="0"]');await pa.click('#hFoot [data-act=h-go]');
 await pa.waitForFunction(()=>document.getElementById('mHist').hidden&&S.trips.find(x=>x.id==='t1').days.length===3);
 chk('Cloud: Etappe wieder da, neue Version',trips.t1.data.days.length===3&&trips.t1.version===v0+1&&trips.t1.data.days[1].id==='d2',{v:trips.t1.version});
 chk('Jetziger Stand vorher gesichert (auch bei Bündelung)',hist.length===h0+1&&hist[hist.length-1].data.days.length===2&&hist[hist.length-1].saved_by==='u1');
 chk('Gerät der Erstellerin: Reihenfolge wie damals',await pa.evaluate(()=>S.trips.find(x=>x.id==='t1').days.map(d=>d.id).join())==='d1,d2,d3');
 await pa.waitForFunction(()=>/zurückgeholt/.test(document.getElementById('toast').textContent),null,{timeout:5000}).catch(()=>{});
 chk('Hinweis nennt den Rückweg',/zurückgeholt.*Frühere Stände/.test(await toast(pa)),await toast(pa));
 await sync(pa);chk('Abgleich danach überschreibt nichts',trips.t1.data.days.length===3&&trips.t1.version===v0+1);

 // Gerät der Mitfahrenden mit neuerem Stand
 await sync(pb);const bs=await pb.evaluate(()=>{const t=S.trips.find(x=>x.id==='t1');return {n:t.days.length,notes:t.notes}});
 chk('Mitfahrende: Etappe kommt beim Abgleich zurück',bs.n===3,bs);
 chk('Mitfahrende: ihre noch nicht hochgeladene Eingabe bleibt obendrauf',bs.notes==='Fähre buchen',bs);
 await sync(pb);chk('Cloud danach: Etappe da und Eingabe von Kette',trips.t1.data.days.length===3&&trips.t1.data.notes==='Fähre buchen');

 // Rückgängig: obersten Stand wählen (= vor dem Zurückholen)
 await sync(pa);await pa.evaluate(()=>histOpen('t1'));await pa.waitForSelector('#mHist:not([hidden]) [data-act=h-pick]');
 // eigene noch nicht hochgeladene Änderung der Erstellerin wird vorher hochgeladen und gesichert
 await pa.evaluate(()=>{const t=S.trips.find(x=>x.id==='t1');t.name='Ostsee 2027';saveLocal()});
 const pick=await pa.evaluate(()=>HI.rows.findIndex(r=>r.data.days.length===2));
 await pa.click(`#hBody [data-act=h-pick][data-i="${pick}"]`);await pa.click('#hFoot [data-act=h-go]');
 await pa.waitForFunction(()=>document.getElementById('mHist').hidden&&S.trips.find(x=>x.id==='t1').days.length===2);
 const last=hist[hist.length-1];
 chk('Rückgängig: Etappe wieder weg',trips.t1.data.days.length===2);
 chk('Eigene ungespeicherte Änderung wurde vorher hochgeladen und liegt im Verlauf',last.data.name==='Ostsee 2027'&&last.data.days.length===3,last.data.name);

 // Inzwischen geändert: Version passt nicht mehr
 await pa.evaluate(()=>histOpen('t1'));await pa.waitForSelector('#mHist:not([hidden]) [data-act=h-pick]');
 trips.t1.version+=5;trips.t1.data=Object.assign(cp(trips.t1.data),{notes:'von woanders'});const vv=trips.t1.version;
 await pa.click('#hBody [data-act=h-pick][data-i="0"]');await pa.click('#hFoot [data-act=h-go]');
 await pa.waitForFunction(()=>/woanders geändert/.test(document.getElementById('toast').textContent));
 chk('Version veraltet: nichts zurückgesetzt',trips.t1.version===vv&&trips.t1.data.notes==='von woanders');
 await pa.waitForFunction(()=>HI&&HI.rows&&!document.getElementById('mHist').hidden);
 chk('Version veraltet: Liste neu geladen, Gerät hat den neuen Stand',await pa.evaluate(()=>S.trips.find(x=>x.id==='t1').notes)==='von woanders');
 await pa.evaluate(()=>{closeM('mHist');HI=null});

 // Funktion fehlt in der Datenbank
 noRpc=true;await pa.evaluate(()=>histOpen('t1'));await pa.waitForSelector('#mHist:not([hidden]) [data-act=h-pick]');
 await pa.click('#hBody [data-act=h-pick][data-i="0"]');await pa.click('#hFoot [data-act=h-go]');
 await pa.waitForFunction(()=>/noch nicht eingerichtet/.test(document.getElementById('toast').textContent));chk('Fehlende Funktion: verständliche Meldung',true);
 chk('Fehlende Funktion: Knopf wieder bedienbar',await pa.evaluate(()=>!document.querySelector('#hFoot .btn.primary').disabled));
 await pa.evaluate(()=>{closeM('mHist');HI=null});noRpc=false;

 // Mitfahrende können per Datenbank nicht zurückholen
 const rb=JSON.parse(db(JSON.stringify({table:'rpc',fn:'trip_restore',args:{p_hid:1,p_version:trips.t1.version},user:B})));
 chk('Mitfahrende: trip_restore abgewiesen',!!rb.error);

 // Ganz gelöscht: Erstellerin löscht, sieht sie unter „Gelöscht“
 trips.t1.data.name='<img src=x onerror=window.__x=1>Ostsee';trips.t1.version++;await sync(pa);await sync(pb);
 await pa.evaluate(()=>delTrip(S.trips.find(x=>x.id==='t1')));await pa.waitForFunction(()=>!S.trips.some(x=>x.id==='t1'));
 chk('Löschen: Hinweis, wo man sie zurückholt',/Reisen.*ganz unten/.test(await toast(pa)),await toast(pa));
 await pa.evaluate(()=>pgOpen('trips'));await pa.waitForSelector('#pgTrips [data-act=h-undel]');
 const del=await pa.$eval('#pgTrips [data-act=h-undel]',e=>e.textContent.replace(/\s+/g,' ').trim());
 chk('Reisen › Gelöscht: Name, Zeitpunkt, Mitfahrende',/Ostsee/.test(del)&&/gelöscht heute, \d\d:\d\d · 1 Mitfahrende/.test(del)&&/Zurückholen/.test(del),del);
 chk('Name nur als Text (kein HTML)',await pa.evaluate(()=>!window.__x&&!document.querySelector('#pgTrips img[src=x]')));
 await sync(pb);await pb.evaluate(()=>pgOpen('trips'));await pb.waitForTimeout(300);
 chk('Mitfahrende sehen die gelöschte Reise nicht',await pb.evaluate(()=>!document.querySelector('#pgTrips [data-act=h-undel]')&&!S.trips.some(x=>x.id==='t1')));
 const rd=JSON.parse(db(JSON.stringify({table:'rpc',fn:'trip_undelete',args:{p_hid:hist.find(h=>h.op==='delete').hid},user:C})));
 chk('Fremde: trip_undelete abgewiesen',!!rd.error);
 await pa.click('#pgTrips [data-act=h-undel]');await pa.waitForFunction(()=>S.trips.some(x=>x.id==='t1'));
 chk('Zurückgeholt: Reise in der Cloud, Erstellerin besitzt sie',trips.t1&&trips.t1.owner==='u1'&&trips.t1.data.days.length===2);
 chk('Zurückgeholt: Mitfahrende wieder eingetragen',members.some(m=>m.trip_id==='t1'&&m.email===B.email));
 chk('Zurückgeholt: Reise geöffnet, Hinweis',await pa.evaluate(()=>S.active==='t1')&&/wieder da.*Mitfahrenden/.test(await toast(pa)),await toast(pa));
 await pa.waitForFunction(()=>!document.querySelector('#pgTrips [data-act=h-undel]'));chk('„Gelöscht“ verschwindet danach',true);
 await sync(pb);chk('Mitfahrende haben die Reise wieder',await pb.evaluate(()=>S.trips.some(x=>x.id==='t1')));

 chk('Keine Skriptfehler',!pa.errs.length&&!pb.errs.length,[...pa.errs,...pb.errs]);
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
