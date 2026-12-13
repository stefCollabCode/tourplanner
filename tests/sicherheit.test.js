/* Radpack-Test: sicherheit – eingeschleuster Code aus geteilten Daten. Aufruf: node tests/sicherheit.test.js (Playwright + Chromium nötig)
   Jedes Textfeld einer Reise, die Schlüssel je Person, Mitglieder-Adressen und Profile enthalten HTML/Skript.
   Die App muss alles als Text zeigen: kein ausgeführtes Skript, kein eingefügtes Element, kein javascript:-Link. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
/* P: bricht aus Text und aus Attributen (" und ') aus; M: als E-Mail-Schlüssel (kleingeschrieben, mit @) */
const P=t=>`x"' data-pwn="${t}"><b class="pwn">${t}</b><img src=x onerror="__x('${t}')">`;
const M=t=>`<b class=pwn>${t}</b><img src=x onerror=__x('${t}')>@x.de`;
const JS=t=>`javascript:__x('${t}')`;
const iso=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv-SE')};
const place=t=>({name:P(t+'name'),addr:P(t+'addr'),link:JS(t+'link'),by:P(t+'by'),status:'gebucht',pp:'<b>',bf:'ja',kind:'<b>'});
const ride=(id,i)=>({id,type:'ride',from:P('from'+i),to:P('to'+i),diff:P('diff'+i),country:P('cc'+i),tour:P('tour'+i),note:P('note'+i),gpx:P('gpx'+i),go:P('go'+i),
 km:50,min:200,up:300,dn:300,acc:place('acc'+i),cands:[Object.assign(place('cand'+i),{id:'c'+i,status:'Idee'})],
 done:{[M('done'+i)]:{km:40,min:100,up:1,dn:1,src:'komoot',tour:P('dtour'+i),at:P('at'+i),st:P('st'+i)},'anna@x.de':{km:40,min:100,up:1,dn:1,src:'hand'}}});
const trip={id:'t1',name:P('tname'),komoot:JS('komoot'),notes:P('notes'),start:iso(-1),go:P('tgo'),persons:3,tent:true,
 fin:{[M('finkey')]:P('fintext'),'anna@x.de':P('finown')},
 days:[{id:'a0',type:'travel',note:P('tnote'),from:P('tfrom'),to:P('tto'),tix:{[M('tixkey')]:{m:P('tixm'),s:'gebucht',n:P('tixn'),ab:'08:00',an:'09:00'}}},
  ride('r1',1),{id:'z1',type:'rest',note:P('rest'),acc:place('racc')},ride('r2',2),{id:'b0',type:'travel',tix:{'anna@x.de':{m:'andere',n:P('ownn')}}}]};
const trips={t1:{id:'t1',owner:'u1',version:1,data:trip},t2:{id:'t2',owner:'u2',version:1,data:{id:'t2',name:P('t2name'),days:[]}}};
const members=[{trip_id:'t1',email:M('mem'),created_at:'2026-01-01T00:00:00Z',invited_by:'u1'},{trip_id:'t2',email:'anna@x.de',created_at:'2026-01-01T00:00:00Z',invited_by:'u2'}];
const profiles=[{id:'u2',email:M('prof'),fig:{j:P('figj'),s:P('figs'),hc:P('fighc')},nick:'<b class=pwn>nk</b>'}];
const db=s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out(JSON.parse(JSON.stringify(Object.values(trips))));
 if(q.table==='trips')return out(q.single?{version:2,owner:'u1'}:[{version:2}]);
 if(q.table==='trip_members'&&q.op==='select')return out(members.filter(m=>q.filters.every(([k,v])=>m[k]===v)));
 if(q.table==='profiles'&&q.op==='select')return out(profiles);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8794,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const errs=[],ran=[];
 try{
 const ctx=await b.newContext({viewport:{width:390,height:844}});const pg=await ctx.newPage();
 pg.on('dialog',d=>d.dismiss());pg.on('pageerror',e=>errs.push(e.message));
 await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>'{}');await pg.exposeFunction('__x',t=>{ran.push(t)});
 await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));
 await pg.route(/nominatim|amazonaws|komoot|openstreetmap|opentopo|arcgis|tile/,rt=>rt.abort());
 await pg.addInitScript(()=>{if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.clear();localStorage.setItem('fake-sb-session',JSON.stringify({user:{id:'u1',email:'anna@x.de'}}))}});
 await pg.goto('http://localhost:8794/');await pg.waitForFunction(()=>USER&&S.trips.some(t=>t.id==='t1')&&S.trips.some(t=>t.id==='t2'));
 await pg.evaluate(()=>{S.active='t1';render()});await pg.waitForSelector('#rail .day');
 /* Prüfung des sichtbaren Zustands: eingefügte Elemente/Attribute, javascript:-Links */
 const scan=()=>pg.evaluate(()=>{const o=[];document.querySelectorAll('.pwn,[data-pwn]').forEach(e=>o.push(e.dataset.pwn||e.textContent));
  document.querySelectorAll('[href],[src],[xlink\\:href]').forEach(e=>{for(const a of ['href','src','xlink:href']){const v=e.getAttribute(a);if(v&&/^\s*javascript:/i.test(v))o.push(a+'='+v)}});return o});
 const text=()=>pg.evaluate(()=>document.body.innerText+' '+[...document.querySelectorAll('input,textarea')].map(i=>i.value).join(' '));
 const closeAll=()=>pg.evaluate(()=>document.querySelectorAll('.modal:not([hidden])').forEach(m=>closeM(m.id)));
 const sheet=async(name,fn,id,see)=>{await closeAll();await pg.waitForFunction(()=>!document.querySelector('.modal:not([hidden])'));await pg.evaluate(fn);
  await pg.waitForFunction(id=>{const m=document.getElementById(id);return m&&!m.hidden&&!/Lade …/.test(m.innerText)},id);
  const f=await scan();chk(`${name}: nichts eingeschleust`,!f.length,f);if(see){const t=await text();chk(`${name}: Eingabe als Text sichtbar`,t.includes(see),see)}};

 // 0. Kontrolle: der Prüfer erkennt eingefügtes HTML
 await pg.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<b class="pwn" id="ctl">kontrolle</b>'));
 chk('Kontrolle: Prüfer erkennt eingefügtes HTML',(await scan()).includes('kontrolle'));await pg.evaluate(()=>document.getElementById('ctl').remove());

 // 1. Ansichten
 for(const [v,see] of [['tour','<b class="pwn">tname</b>'],['route','<b class="pwn">tname</b>'],['naechte','<b class="pwn">acc1name</b>']]){
  await pg.click(`[data-go="${v}"]`);await pg.waitForFunction(v=>location.hash==='#'+v||document.querySelector(`[data-go="${v}"].on`),v);
  const f=await scan();chk(`Ansicht ${v}: nichts eingeschleust`,!f.length,f);chk(`Ansicht ${v}: Eingabe als Text sichtbar`,(await text()).includes(see))}
 await pg.click('[data-go="tour"]');
 chk('Startkarte: „Es geht los …“ als Text',(await text()).includes('<b class="pwn">notes</b>'));
 await pg.evaluate(()=>pgOpen('trips'));await pg.waitForFunction(()=>document.body.innerText.includes('t2name'));
 {const f=await scan();chk('Reisen: nichts eingeschleust',!f.length,f)}
 await pg.evaluate(()=>pgOpen('acct'));await pg.waitForFunction(()=>/Über die App/.test(document.body.innerText));
 {const f=await scan();chk('Konto: nichts eingeschleust',!f.length,f)}

 // 2. Blätter
 await sheet('Anreise','dayOpen(0)','mDay','<b class="pwn">tixn</b>');
 await sheet('Etappe 1','dayOpen(1)','mDay','<b class="pwn">cand1name</b>');
 await sheet('Ruhetag','dayOpen(2)','mDay','<b class="pwn">raccaddr</b>');
 await sheet('Rückreise','dayOpen(4)','mDay');
 await sheet('Gefahrene Tour','gdOpen(1)','mDone');
 await sheet('Angekommen','finOpen()','mFin','<b class="pwn">fintext</b>');
 await sheet('Mitfahrende','memOpen()','mMem','<b class=pwn>mem</b>');
 await sheet('Figur','figOpen()','mFig');
 await sheet('Reise bearbeiten','wizOpen("edit")','mWiz');
 for(let s=2;s<=3;s++){await pg.evaluate(()=>wizNext());const f=await scan();chk(`Assistent Schritt ${s}: nichts eingeschleust`,!f.length,f)}
 await closeAll();

 // 3. Links nur http(s); kein Skript ausgeführt, keine Fehler
 const links=await pg.evaluate(()=>{dayOpen(1);return [...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>!/^(https?:|#|mailto:|$)/i.test(h))});
 chk('Alle Links beginnen mit http(s), # oder mailto:',!links.length,links);
 await pg.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 chk('Kein eingeschleustes Skript ausgeführt',!ran.length,ran);
 chk('Keine Seitenfehler durch kaputte Eingaben',!errs.length,errs.slice(0,5));
 }catch(e){bad++;console.log('❌ Abbruch:',e.message.split('\n')[0])}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
