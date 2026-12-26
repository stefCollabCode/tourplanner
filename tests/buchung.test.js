/* Radpack-Test: buchung (8.71) – „Neu seit deinem letzten Besuch“: Bucht, storniert oder bucht jemand anderes eine Unterkunft um,
   zeigt die App das beim Öffnen gesammelt in einem Blatt; „Neu“ steht in der Nächte-Liste, bis die Nacht geöffnet wurde.
   Eigene Änderungen (auch von einem anderen eigenen Gerät) melden sich nicht; nie mitten in einer Eingabe.
   Aufruf: node tests/buchung.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const U={a:{id:'u1',email:'anna@x.de'},b:{id:'u2',email:'ben@x.de'}};
const day=(i,to,acc)=>({id:'d'+i,type:'ride',from:'Ort'+i,to,km:40,acc});
const mkTrip=()=>({id:'t1',name:'Donau',start:'2027-06-12',persons:2,rooms:1,tent:false,days:[day(0,'Linz',{status:'gebucht',name:'Pension Linz'}),day(1,'Grein',{status:'offen',name:''}),day(2,'Melk',{status:'offen',name:''}),day(3,'Krems',{status:'offen',name:''}),day(4,'Wien',{status:'offen'})]});
const trips={t1:{id:'t1',owner:'u1',version:1,data:mkTrip()}};
const members=[{trip_id:'t1',email:'ben@x.de',invited_by:'u1',created_at:'2026-01-01T00:00:00Z'}];
const profiles={u1:{id:'u1',email:'anna@x.de',nick:'Anna',fig:null},u2:{id:'u2',email:'ben@x.de',nick:'Ben',fig:null}};
const isMem=(u,id)=>trips[id]&&(trips[id].owner===u.id||members.some(m=>m.trip_id===id&&m.email===u.email));
const f=(q,r)=>q.filters.every(([k,v])=>r[k]===v);
const db=async s=>{const q=JSON.parse(s),u=q.user,out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'){if(q.op==='select')return out(Object.values(trips).filter(t=>isMem(u,t.id)).map(t=>JSON.parse(JSON.stringify(t))));
  if(q.op==='update'){const r=Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t));r.forEach(t=>{t.data=JSON.parse(JSON.stringify(q.payload.data));t.version++});return out(r.map(t=>({version:t.version})))}}
 if(q.table==='trip_members'&&q.op==='select')return out(members.filter(m=>isMem(u,m.trip_id)&&f(q,m)));
 if(q.table==='profiles'&&q.op==='select')return out(Object.values(profiles));
 return out([])};
let pass=0,fail=0;const chk=(m,c,x)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m+(c?'':' '+JSON.stringify(x)))};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8797,async()=>{
 const b=await chromium.launch();const errs=[];try{
 const dev=async(who,scheme)=>{const ctx=await b.newContext({viewport:{width:390,height:844},colorScheme:scheme||'light'});const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('dialog',d=>{errs.push('dialog '+d.message());d.dismiss()});
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>'{}');await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(u=>{if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.clear();localStorage.setItem('fake-sb-session',JSON.stringify({user:u}))}},U[who]);
  await pg.goto('http://localhost:8797/');await pg.waitForFunction(()=>S.trips.some(t=>t.id==='t1')&&CST==='ok'&&!document.getElementById('spl'));
  await pg.evaluate(()=>{S.active='t1';render()});return pg};
 const sheet=pg=>pg.evaluate(()=>!document.getElementById('mBk').hidden);
 const rows=pg=>pg.evaluate(()=>[...document.querySelectorAll('#bkBody .row')].map(r=>r.textContent.replace(/\s+/g,' ').trim()));
 /* Eintragen wie von Hand im Tag-Blatt: Status und Name der gewählten Unterkunft, Speichern, Hochladen abwarten */
 const book=async(pg,i,status,name)=>{await pg.evaluate(([i,status,name])=>{dayOpen(i);const c=document.querySelector('#mDay [data-acc="1"]');c.querySelector('[data-k="name"]').value=name;c.querySelector('[data-k="status"]').value=status;daySave()},[i,status,name]);
  const t0=Date.now();while(!(trips.t1.data.days[i].acc.name===name&&trips.t1.data.days[i].acc.status===status)){if(Date.now()-t0>8000)throw new Error('nicht hochgeladen '+name);await new Promise(r=>setTimeout(r,50))}
  await pg.waitForFunction(()=>CST==='ok')};
 /* „App wieder öffnen“: zurück in den Vordergrund → Abgleich → Blatt */
 const reopen=async pg=>{await pg.evaluate(()=>{BKOPEN=true;cloudNow()});await pg.waitForFunction(()=>CST==='ok'&&!BKOPEN,null,{timeout:8000}).catch(()=>{})};
 const A=await dev('a'),B=await dev('b');
 chk('Beim ersten Öffnen kein Blatt (Stand gilt als gesehen)',!(await sheet(A))&&!(await sheet(B)));
 // 1: Ben bucht → bei Anna beim Öffnen „Ben hat … gebucht“
 await book(B,1,'gebucht','Gasthof zur Donau');
 const acc=await B.evaluate(()=>cur().days[1].acc);chk('Buchung trägt Konto und Zeit (bu/bt)',acc.bu==='u2'&&/^\d{4}-\d\d-\d\dT.*Z$/.test(acc.bt),acc);
 chk('Bei Ben selbst kein Blatt und kein „Neu“',!(await sheet(B))&&!(await B.evaluate(()=>bkNew(cur(),cur().days[1]))));
 await reopen(A);chk('Anna: Blatt beim Öffnen',await sheet(A));
 let R=await rows(A);chk('Text „Ben hat Gasthof zur Donau gebucht“ mit Datum und Ort',R.length===1&&/Ben hat Gasthof zur Donau gebucht/.test(R[0])&&/13\.06\..*Grein/.test(R[0]),R);
 chk('Figur der buchenden Person in der Zeile',await A.evaluate(()=>!!document.querySelector('#bkBody .row .fig')));
 await A.evaluate(()=>pgOpen(null)||$('[data-go="naechte"]').click());await A.waitForSelector('.nrow .newp');
 chk('Nächte-Liste: „Neu“ an genau dieser Nacht',await A.evaluate(()=>[...document.querySelectorAll('.nrow')].filter(r=>r.querySelector('.newp')).map(r=>r.dataset.i).join()==='1'));
 const tap=await A.evaluate(()=>{const r=document.querySelector('#bkBody .row').getBoundingClientRect();return [r.width,r.height]});chk('Zeile antippbar ≥ 44 pt',tap[1]>=44,tap);
 await A.click('#mBk [data-act="bk-close"].primary');chk('„Alles klar“ schließt, Liste geleert',!(await sheet(A))&&await A.evaluate(()=>bkGet().q.length===0));
 chk('„Neu“ bleibt nach „Alles klar“ stehen',await A.evaluate(()=>!!document.querySelector('.nrow[data-i="1"] .newp')));
 await A.evaluate(()=>dayOpen(1));chk('Nacht geöffnet → „Neu“ weg',await A.evaluate(()=>!document.querySelector('.nrow[data-i="1"] .newp')&&!bkNew(cur(),cur().days[1])));
 await A.evaluate(()=>closeM('mDay'));
 await reopen(A);chk('Erneut geöffnet ohne Änderung: kein Blatt',!(await sheet(A)));
 // 2: Storno und Umbuchung
 await book(B,1,'offen','');await book(B,2,'gebucht','Hotel A');await reopen(A);R=await rows(A);
 chk('Storno: „Ben hat Gasthof zur Donau storniert · wieder offen“',R.some(x=>/Ben hat Gasthof zur Donau storniert/.test(x)&&/wieder offen/.test(x)),R);
 chk('Mehrere Änderungen gesammelt in einem Blatt',R.length===2,R);await A.evaluate(()=>bkClose());
 await book(B,2,'gebucht','Hotel B');await reopen(A);R=await rows(A);
 chk('Umbuchung: „jetzt Hotel B statt Hotel A“',R.length===1&&/Ben hat umgebucht: jetzt Hotel B statt Hotel A/.test(R[0]),R);
 // Schließen über ✕/Griff leert ebenso
 await A.evaluate(()=>sheetClose(document.getElementById('mBk')));chk('Schließen über Griff/✕ leert ebenso',!(await sheet(A))&&await A.evaluate(()=>bkGet().q.length===0));
 // 3: Neue Vorschläge/„angefragt“ melden sich nicht
 await book(B,3,'angefragt','Pension Krems');await reopen(A);chk('„angefragt“ meldet sich nicht',!(await sheet(A)));
 // 4: Eigene Buchung von einem anderen eigenen Gerät → keine Meldung
 const A2=await dev('a');await book(A2,3,'gebucht','Pension Krems');await reopen(A);
 chk('Eigene Buchung vom anderen Gerät: kein Blatt',!(await sheet(A))&&await A.evaluate(()=>!bkNew(cur(),cur().days[3])));
 // 5: Nie mitten in einer Eingabe: offenes Blatt → nichts; beim nächsten Öffnen dann schon
 await book(B,1,'gebucht','Hotel Grein');await A.evaluate(()=>openM('mMem'));await reopen(A);
 chk('Anderes Blatt offen: kein Hinweis-Blatt darüber',!(await sheet(A)));
 chk('… aber schon „Neu“ in der Liste und vorgemerkt',await A.evaluate(()=>bkNew(cur(),cur().days[1])&&bkGet().q.length===1));
 await A.evaluate(()=>closeM('mMem'));await A.evaluate(()=>cloudNow());await A.waitForFunction(()=>CST==='ok');await A.waitForTimeout(300);
 chk('Abgleich ohne Öffnen (BKOPEN aus): kein Blatt',!(await sheet(A)));
 await reopen(A);chk('Beim nächsten Öffnen: Blatt mit der Buchung',await sheet(A)&&/Hotel Grein/.test((await rows(A)).join()));
 // 6: Antippen öffnet die Nacht
 await A.click('#bkBody .row');chk('Antippen: Hinweis zu, Tag-Blatt der Nacht offen',!(await sheet(A))&&await A.evaluate(()=>!$('#mDay').hidden&&D&&D.i===1));
 await A.evaluate(()=>closeM('mDay'));
 // 7: Neustart mit vorgemerktem Hinweis → nach dem Startbild
 await book(B,1,'gebucht','Hotel Grein Neu');await A.evaluate(()=>{BKOPEN=false;cloudNow()});await A.waitForFunction(()=>CST==='ok'&&bkGet().q.length===1);
 await A.reload();await A.waitForFunction(()=>!document.getElementById('spl')&&CST==='ok');await A.waitForFunction(()=>!$('#mBk').hidden,null,{timeout:8000}).catch(()=>{});
 chk('Neustart: Blatt nach dem Startbild',await sheet(A)&&/Hotel Grein Neu/.test((await rows(A)).join()));await A.evaluate(()=>bkClose());
 // 8: Früherer Stand zurückgeholt (ältere Zeit) → keine Meldung
 const old=JSON.parse(JSON.stringify(trips.t1.data));old.days[1].acc={status:'offen',name:'',bu:'u2',bt:'2026-01-01T00:00:00.000Z'};trips.t1.data=old;trips.t1.version++;
 await reopen(A);chk('Älterer Stand zurückgeholt: kein Blatt',!(await sheet(A)));
 // 9: HTML im Namen nur als Text
 await B.evaluate(()=>cloudNow());await B.waitForFunction(()=>CST==='ok');
 await book(B,1,'gebucht','<img src=x onerror="window.__x=1">');await reopen(A);
 chk('HTML im Unterkunftsnamen nur als Text',await sheet(A)&&await A.evaluate(()=>!document.querySelector('#bkBody img')&&!window.__x&&/<img/.test(document.getElementById('bkBody').textContent)));
 await A.evaluate(()=>bkClose());
 // 10: Bereinigung: kaputte bu/bt fallen weg
 chk('Bereinigung: ungültige bt/bu entfernt',await A.evaluate(()=>{const t=fixTrip({id:'x',name:'x',days:[{id:'q',type:'ride',acc:{status:'gebucht',bu:{a:1},bt:'gestern'}},{id:'r',type:'ride',acc:{}}]});const a=t.days[0].acc;return !('bu' in a)&&!('bt' in a)}));
 chk('Ohne bu/bt bleibt die Nacht unverändert (keine neuen Felder)',await A.evaluate(()=>{const t=fixTrip({id:'x',name:'x',days:[{id:'q',type:'ride',acc:{status:'offen'}},{id:'r',type:'ride',acc:{}}]});return !('bu' in t.days[0].acc)&&!('bt' in t.days[0].acc)}));
 // 11: Kontrast „Neu“ hell/dunkel
 const con=pg=>pg.evaluate(()=>{const s=document.createElement('span');s.className='newp';s.textContent='Neu';document.body.appendChild(s);const p=c=>c.match(/[\d.]+/g).map(Number),L=c=>{const [r,g,b]=p(c).slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
  const cs=getComputedStyle(s),a=L(cs.color),c=L(cs.backgroundColor),fs=parseFloat(cs.fontSize);s.remove();return [(Math.max(a,c)+.05)/(Math.min(a,c)+.05),fs]});
 const D2=await dev('a','dark');for(const [n,pg] of [['hell',A],['dunkel',D2]]){const [c,fs]=await con(pg);chk(`„Neu“ Kontrast ${n} ≥ 4,5:1 (${c.toFixed(2)}), Schrift ≥ 11`,c>=4.5&&fs>=11)}
 // 12: Abmelden löscht den gemerkten Stand
 chk('Gemerkter Stand liegt im Gerät',await A2.evaluate(()=>!!localStorage.getItem(LS+'-bk')));
 A2.on('dialog',d=>d.accept());await A2.evaluate(()=>cloudLogout());await A2.waitForFunction(()=>!USER);
 chk('Abmelden löscht den gemerkten Stand',await A2.evaluate(()=>!localStorage.getItem(LS+'-bk')&&BK===null));
 // 13: Version
 {const v=await B.evaluate(()=>(VERSION.match(/Version (\d+)\.(\d+)/)||[]).slice(1).join('.')),c=(fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/planer-(\d+\.\d+)/)||[])[1],n=x=>{const[a,b]=String(x).split('.');return +a*1000+ +b};
 chk('Version ab 8.71 ('+v+')',n(v)>=n('8.71'));chk('Cache passt zur Version (planer-'+c+')',c===v)}
 }catch(e){fail++;console.log('❌ Abbruch',e.message)}
 chk('keine Skriptfehler',!errs.length,errs);console.log(pass+' bestanden, '+fail+' fehlgeschlagen');await b.close();srv.close();process.exit(fail?1:0)});
