/* Radpack-Test: packliste – Aufruf: node tests/packliste.test.js (Playwright + Chromium nötig)
   Packliste: eigene Karte vor der Startkarte (nur angemeldet), Vorlage im Profil (profiles.pack), Stand je Reise in trip.pack,
   Camping/Unterkunft, Varianten, Zelte mit Teilen, gemeinsame Sachen, Ergänzen, Vorlage bearbeiten, Import, Zusammenführen, Sicherheit.
   8.32: Vorlage privat (Tabelle packs, nur eigene lesbar), Mitfahrende sehen nur den Stand s in der Reise, Übernahme aus profiles.pack. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'anna@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const trip={id:'p1',name:'Packtour',start:iso(20),persons:2,tent:true,tents:1,pack:{'ben@example.org':{s:{n:10,k:4,w:3000,p:1200}}},days:[{id:'d0',type:'ride',from:'A',to:'B',km:50},{id:'d1',type:'ride',from:'B',to:'C',km:40},{id:'d2',type:'ride',from:'C',to:'D',km:60}]};
const XSS='<img src=x onerror="window.__x=1">';
const benPack={items:[{id:'b1',t:'Zelt',c:'Ausrüstung',m:'c',n:1,sh:1,v:[{id:'bv1',t:'Hilleberg',p:[{id:'bp1',t:'Außenzelt',g:900},{id:'bp2',t:'Gestänge '+XSS,g:400}]}]},
 {id:'b2',t:'Socken '+XSS,c:'Radkleidung',m:'b',n:2,g:40},{id:'b3',t:'Schlafsack',c:'Ausrüstung',m:'c',n:1,g:800}],bike:9.2};
const db={trip:JSON.parse(JSON.stringify(trip)),ver:1,prof:{u1:{id:'u1',email:me.email,fig:null,nick:'Speiche',pack:null},u2:{id:'u2',email:'ben@example.org',fig:null,nick:'Ben',pack:null}},packs:{u2:{id:'u2',pack:benPack}},packUps:0,reads:[]};
const handler=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:'p1',data:db.trip,version:db.ver,owner:'u1'}]);
 if(q.table==='trips'&&q.op==='update'){db.trip=q.payload.data;db.ver++;return out([{version:db.ver}])}
 if(q.table==='trip_members'&&q.op==='select')return out([{trip_id:'p1',email:'ben@example.org',created_at:'2026-01-01T00:00:00Z',invited_by:'u1'}]);
 /* packs wie in schema.sql: lesen und schreiben nur die eigene Zeile */
 if(q.table==='packs'&&db.noPacks)return out(null,{code:'PGRST205',message:"Could not find the table 'public.packs' in the schema cache"});
 if(q.table==='packs'&&q.op==='select'){db.reads.push('packs');return out(Object.values(db.packs).filter(x=>x.id===q.user.id))}
 if(q.table==='packs'&&q.op==='upsert'){const p=q.payload;if(p.id!==q.user.id)return out(null,{message:'rls'});db.packs[p.id]=Object.assign({},p);db.packUps++;return out(null)}
 if(q.table==='profiles'&&q.op==='select'){if(/pack/.test(q.cols||''))db.reads.push('profiles.pack');const cols=(q.cols||'').split(',');return out(Object.values(db.prof).map(p=>Object.fromEntries(cols.map(c=>[c,p[c]]))))}
 if(q.table==='profiles'&&q.op==='upsert'){const p=q.payload;if(p.id!==q.user.id)return out(null,{message:'rls'});Object.assign(db.prof[p.id],p);if('pack' in p)db.profPackUps=(db.profPackUps||0)+1;return out(null)}
 return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8794,async()=>{
 const b=await chromium.launch();const errs=[];
 const mk=async(sess,ls)=>{const pg=await (await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('dialog',d=>d.accept());
  await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(([l,s,t])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);if(s)localStorage.setItem('fake-sb-session',JSON.stringify({user:l}));if(t)localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},[me,sess,ls]);
  await pg.goto('http://localhost:8794/');return pg};
 try{
 /* ---- ohne Anmeldung: keine Packliste ---- */
 let pg=await mk(false,trip);await pg.waitForFunction(()=>document.querySelector('#rail .day.start')&&AUTHOK);
 chk('Ohne Anmeldung: keine Packliste-Karte',!(await pg.$('#rail .day.pack')));
 await pg.evaluate(()=>pgOpen('acct'));chk('Ohne Anmeldung: kein Abschnitt Packliste im Konto',!(await pg.textContent('#pgAcct')).includes('Meine Packliste'));
 await pg.context().close();

 /* ---- angemeldet ---- */
 pg=await mk(true,null);await pg.waitForFunction(()=>document.querySelector('#rail .day.pack')&&document.querySelector('#rail .day.start'));
 await pg.waitForTimeout(300);
 let st=await pg.evaluate(()=>{const r=$('#rail'),c=[...r.querySelectorAll('.day')];return {first:c[0].classList.contains('pack'),on:r.querySelector('.day.on')&&r.querySelector('.day.on').className,l:r.parentElement.querySelector('.rnav.l').hidden,lbl:$('#rLbl').textContent}});
 chk('Packliste-Karte steht vor der Startkarte',st.first,st);chk('Beim Öffnen ist die Startkarte aktiv, nicht die Packliste',/start/.test(st.on)&&st.lbl==='Gesamte Tour',st);chk('« zur Startkarte ausgeblendet, wenn die Startkarte in der Mitte steht',st.l,st);
 chk('Packliste-Karte ohne Vorlage: Hinweis „Noch keine Packliste“',(await pg.textContent('#rail .day.pack')).includes('Noch keine Packliste'));
 await pg.evaluate(()=>{$('#rail').scrollLeft=0});await pg.waitForFunction(()=>PON&&/Packliste/.test($('#rLbl').textContent));
 st=await pg.evaluate(()=>({pon:$('#tour').classList.contains('pon'),on:$('#rail .day.pack').classList.contains('on')}));chk('Wischen zur Packliste: Anzeige oben „Packliste · Dein Gepäck“, Grat ausgegraut',st.pon&&st.on,st);
 chk('Packliste-Karte lässt sich nicht verschieben',await pg.evaluate(()=>dragCard({target:$('#rail .day.pack .meta')})===null));
 await pg.evaluate(()=>railEnd(false));await pg.waitForFunction(()=>!PON&&$('#rLbl').textContent==='Gesamte Tour');chk('« springt zur Startkarte (nicht zur Packliste)',await pg.evaluate(()=>$('#rail .day.start').classList.contains('on')));

 await pg.click('#rail .day.pack');await pg.waitForSelector('#mPack:not([hidden]) .pk-empty');chk('Blatt öffnet mit Startmöglichkeiten',true);
 await pg.click('#mPack [data-act="pk-start"]');await pg.waitForFunction(()=>myT()&&myT().items.length>100);
 await pg.waitForFunction(()=>true);await pg.waitForTimeout(100);
 const n=await pg.evaluate(()=>myT().items.length);chk('Vorschlag geladen (156 Gegenstände)',n===156,n);
 await pg.waitForFunction(()=>!PK.dirty);chk('Vorlage in der privaten Tabelle packs gespeichert, nicht im Profil',db.packs.u1&&db.packs.u1.pack.items.length===156&&!db.prof.u1.pack&&!db.profPackUps,{p:!!db.prof.u1.pack,u:db.profPackUps});
 chk('Fremde Vorlage wird nicht geladen',await pg.evaluate(()=>typeof PACKS==='undefined'&&!JSON.stringify(localStorage).includes('Hilleberg')));
 const zelt=await pg.evaluate(()=>{const z=myT().items.find(x=>x.t==='Zelt');return z&&z.v.map(v=>[v.t,vW(v),v.p.length])});
 chk('8.50: Vorschlag ohne Gewichte und Marken – Zelt als „Mein Zelt“ mit Teilen ohne Gewicht',JSON.stringify(zelt)===JSON.stringify([['Mein Zelt',0,6]])&&await pg.evaluate(()=>!myT().items.some(x=>x.g||x.v&&x.t!=='Zelt')),zelt);
 /* Für die weiteren Prüfungen trägt die Person eigene Zelte und Rücklichter mit Gewichten in die Vorlage ein (wie bis 8.47 im Vorschlag) */
 await pg.evaluate(()=>{const T=myT(),P=L=>L.map(([t,g])=>({id:uid(),t,g}));tplSet(Object.assign({},T,{items:T.items.map(x=>x.t==='Zelt'?Object.assign({},x,{v:[{id:uid(),t:'MSR',p:P([['Außenzelt inkl. Sack',582],['Innenzelt inkl. Sack',551],['Zeltstangen inkl. Sack',390],['Zeltplane (Unterlage)',287],['Heringe inkl. Sack',145]])},{id:uid(),t:'Durston X-Dome 2',p:P([['Außenzelt',500],['Außenzelt-Sack',15],['Innenzelt',420],['Innenzelt-Sack',32],['Zeltstangen inkl. Sack',337],['Abspannseile inkl. Sack',35],['Heringe inkl. Sack',188],['Unterlegplane',145]])}]}):x.t==='Rücklicht'?Object.assign({},x,{v:[{id:uid(),t:'Leyzine',g:79},{id:uid(),t:'Sigma',g:25},{id:uid(),t:'B’TWIN',g:12}]}):x)}));packRender()});
 await pg.waitForFunction(()=>!PK.dirty);
 const zelt2=await pg.evaluate(()=>{const z=myT().items.find(x=>x.t==='Zelt');return z&&z.v.map(v=>[v.t,vW(v)])});
 chk('Zelt mit beiden Varianten und Teilgewichten',JSON.stringify(zelt2)===JSON.stringify([['MSR',1955],['Durston X-Dome 2',1672]]),zelt2);

 /* Camping / Unterkunft */
 let c=await pg.evaluate(()=>{const t=cur();return {c:pMine(t,myT(),{}).length,u:pMine(t,myT(),{mode:'u'}).length}});
 chk('Camping-Liste enthält mehr als Unterkunft-Liste',c.c>c.u&&c.u>0,c);
 const rows=async()=>pg.$$eval('#pkBody .pk-row',x=>x.length);let r1=await rows();
 const mtx=await pg.$$eval('#pkBody .pk-mode button',x=>x.map(b=>b.textContent.trim()+':'+b.getAttribute('aria-pressed')));
 chk('Auswahl zeigt nur „Unterkunft“ und „Camping“, Camping gewählt',JSON.stringify(mtx)==='["Unterkunft:false","Camping:true"]',mtx);
 await pg.click('#pkBody .pk-mode [data-v="c"]');chk('Gewählte Liste erneut antippen ändert nichts',await pg.evaluate(()=>!pE(cur()).mode));
 await pg.click('#pkBody .pk-mode [data-v="u"]');await pg.waitForFunction(()=>pE(cur()).mode==='u');let r2=await rows();chk('Umschalten auf Unterkunft für diese Reise',r2<r1&&await pg.$eval('#pkBody .pk-mode [data-v="u"]',b=>b.getAttribute('aria-pressed')==='true'),[r1,r2]);
 await pg.click('#pkBody .pk-mode [data-v="c"]');await pg.waitForFunction(()=>!pE(cur()).mode);chk('Zurück auf Camping: Wahl entfällt (folgt wieder der Reise)',true);

 /* Abhaken */
 const first=await pg.$eval('#pkBody .pk-row',e=>e.dataset.id);await pg.click('#pkBody .pk-row');await pg.waitForFunction(id=>(pE(cur()).ok||{})[id],first);
 chk('Abhaken speichert in der Reise (pack[E-Mail].ok)',await pg.evaluate(id=>cur().pack['anna@example.org'].ok[id]===1,first));
 await pg.waitForFunction(()=>true);await pg.waitForFunction(()=>S.sync.p1&&S.sync.p1.h===cloudHash(cur()),null,{timeout:8000}).catch(()=>{});
 chk('Abgehakt auch in der Cloud',db.trip.pack&&db.trip.pack['anna@example.org']&&db.trip.pack['anna@example.org'].ok[first]===1,db.trip.pack);
 chk('Karte zeigt „1 von N gepackt“',/1\s*von/.test(await pg.textContent('#rail .day.pack')));

 /* Variante */
 const rl=await pg.evaluate(()=>myT().items.find(x=>x.t==='Rücklicht').id);
 const w0=await pg.evaluate(()=>pStat(cur(),meKey(),myT()).w);
 await pg.selectOption(`#pkBody select[data-pkvar="${rl}"]`,{label:'Sigma'});await pg.waitForFunction(id=>(pE(cur()).var||{})[id],rl);
 const w1=await pg.evaluate(()=>pStat(cur(),meKey(),myT()).w);chk('Variante wählen ändert das Gewicht (Leyzine 79 g → Sigma 25 g)',w0-w1===54,[w0,w1]);

 /* Fehlt was? */
 await pg.click('#pkBody [data-act="pk-add"]');await pg.waitForSelector('#mPackAdd:not([hidden])');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');await pg.fill('#paT','Kabelbinder');await pg.fill('#paG','12');await pg.click('#mPackAdd [data-act="pa-save"]');
 await pg.waitForFunction(()=>myT().items.some(x=>x.t==='Kabelbinder'));chk('„Fehlt was?“ mit Häkchen landet in der Vorlage',true);
 await pg.click('#pkBody [data-act="pk-add"]');await pg.waitForSelector('#mPackAdd:not([hidden])');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');await pg.fill('#paT','Sonnencreme extra');await pg.uncheck('#paTpl');await pg.click('#mPackAdd [data-act="pa-save"]');
 await pg.waitForFunction(()=>pTA(cur(),myT()).some(x=>x.t==='Sonnencreme extra'));
 await pg.waitForFunction(()=>!PK.dirty);
 chk('Ergänzung „nur diese Reise“ privat (in packs, nicht in der Reise)',db.packs.u1.pack.ta&&db.packs.u1.pack.ta.p1.some(x=>x.t==='Sonnencreme extra')&&!JSON.stringify(db.trip.pack||{}).includes('Sonnencreme'));
 chk('Ohne Häkchen nur für diese Reise (nicht in der Vorlage)',!(await pg.evaluate(()=>myT().items.some(x=>x.t==='Sonnencreme extra')))&&(await pg.textContent('#pkBody')).includes('nur diese Reise'));

 /* Gemeinsam: Zelt wählen, Teile verteilen, gemeinsame Sachen */
 await pg.click('#pkBody [data-act="pk-tab"][data-v="sh"]');await pg.waitForSelector('#pkBody select[data-pktent="z1"]');
 const opts=await pg.$$eval('#pkBody select[data-pktent="z1"] option',x=>x.map(o=>o.value));chk('Zeltauswahl: nur Zelte aus der eigenen Vorlage',opts.includes('MSR')&&opts.includes('Durston X-Dome 2')&&!opts.includes('Hilleberg'),opts);
 const seed=await pg.evaluate(()=>(cur().pack['*'].items||[]).map(x=>x.id+':'+x.t));chk('Gemeinsame Sachen aus der Vorlage übernommen (feste Kennungen)',seed.length>=5&&seed.every(s=>/^s[0-9a-z]+:/.test(s))&&!seed.some(s=>/Zelt:/.test(s)),seed);
 await pg.selectOption('#pkBody select[data-pktent="z1"]','Durston X-Dome 2');await pg.waitForFunction(()=>pSh(cur()).tents&&pSh(cur()).tents[0].p.length===8);
 chk('Zelt gewählt: 8 Teile des Durston erscheinen',(await pg.$$eval('#pkBody [data-z="z1"].pk-who',x=>x.length))===8);
 await pg.click('#pkBody [data-z="z1"].pk-who >> nth=0');await pg.waitForFunction(()=>pSh(cur()).tents[0].p[0].who==='anna@example.org');
 const sw=await pg.evaluate(()=>pStat(cur(),meKey(),myT()).sw);chk('„Ich nehm’s“: Teilgewicht zählt bei mir (Außenzelt 500 g)',sw===500,sw);
 await pg.click('#pkBody .pk-row[data-z="z1"] >> nth=1');chk('Abhaken eines Teils, das jemand anders/niemand trägt, geht nicht',!(await pg.evaluate(()=>pSh(cur()).tents[0].p[1].ok)));
 await pg.click('#pkBody .pk-row[data-z="z1"] >> nth=0');await pg.waitForFunction(()=>pSh(cur()).tents[0].p[0].ok===1);chk('Eigenes Teil abhaken',true);
 const sh0=await pg.$eval('#pkBody .pk-who[data-act="pk-who"]:not([data-z])',e=>e.dataset.id);await pg.click(`#pkBody .pk-who[data-id="${sh0}"]:not([data-z])`);
 await pg.waitForFunction(id=>pSh(cur()).items.find(x=>x.id===id).who==='anna@example.org',sh0);chk('Gemeinsame Sache übernehmen',true);
 chk('Gewicht je Person: Balken für beide',(await pg.$$eval('#pkBody .pk-bal li',x=>x.length))===2);
 chk('Gewicht je Person zeigt die ganze Liste (auch ohne Häkchen)',await pg.evaluate(()=>{const st=pStat(cur(),meKey(),myT());return $('#pkBody .pk-bal li .pk-w').textContent===kgTxt(st.w+st.sw)&&st.w>0}));

 /* 8.52: Reiter „Andere“ entfernt, nur noch Meine / Gemeinsam */
 chk('Reiter nur Meine und Gemeinsam (kein „Andere“)',JSON.stringify(await pg.$$eval('#pkBody [data-act="pk-tab"]',b=>b.map(x=>x.dataset.v+':'+x.textContent)))===JSON.stringify(['me:Meine','sh:Gemeinsam']));
 chk('Stand der Mitfahrenden fließt weiter in „Gewicht je Person“',await pg.evaluate(()=>{const st=pStat(cur(),'ben@example.org',null);return st.has&&st.ok===4&&st.n===10}));
 {const s=await pg.evaluate(()=>{const t=cur(),e=t.pack[meKey()],st=pStat(t,meKey(),myT());return {s:e.s,want:{n:st.n,k:st.ok,w:st.w,p:st.pw-st.psw},keys:Object.keys(e)}});
  chk('Eigener Stand für die Mitfahrenden in der Reise (nur Zahlen)',JSON.stringify(s.s)===JSON.stringify(s.want)&&s.s.n>50,s);
  const tp=await pg.evaluate(()=>JSON.stringify(cur().pack[meKey()]));chk('In der Reise stehen keine Gegenstände aus der Vorlage',!/Schlafsack|Zahnbürste|Radhose/.test(tp),tp.slice(0,300));}
 /* Blatt springt nicht: gleiche Höhe und Lage in Meine / Gemeinsam, Wechsel beginnt oben */
 const geo=async v=>{await pg.click(`#pkBody [data-act="pk-tab"][data-v="${v}"]`);await pg.waitForSelector(`#pkBody [data-act="pk-tab"][data-v="${v}"][aria-pressed="true"]`);return pg.evaluate(()=>{const r=$('#mPack>form').getBoundingClientRect();return [Math.round(r.top),Math.round(r.height),$('#pkBody').scrollTop]})};
 await pg.click('#pkBody [data-act="pk-tab"][data-v="me"]');await pg.evaluate(()=>{$('#pkBody').scrollTop=400});
 const G=[await geo('sh'),await geo('me'),await geo('sh'),await geo('me')];
 chk('Packliste bleibt beim Wechsel der Reiter an derselben Stelle',G.every(g=>g[0]===G[0][0]&&g[1]===G[0][1]),G);
 chk('Reiterwechsel beginnt oben in der Liste',G.every(g=>g[2]===0),G);

 /* Vorlage bearbeiten */
 await pg.click('#pkBody [data-act="pk-tab"][data-v="me"]');await pg.click('#pkBody [data-act="pk-tpl"]');await pg.waitForSelector('#mPackT:not([hidden]) details.pk-cat');
 const zid=await pg.evaluate(()=>myT().items.find(x=>x.t==='Zelt').id);await pg.evaluate(()=>document.querySelectorAll('#ptBody details').forEach(d=>d.open=true));
 await pg.click(`#ptBody [data-act="pi-open"][data-id="${zid}"]`);await pg.waitForSelector('#mPackI:not([hidden]) .pi-v');
 chk('Gegenstand-Blatt zeigt Varianten mit Teilen',(await pg.$$eval('#piBody .pi-v',x=>x.length))===2&&(await pg.$$eval('#piBody .pi-p',x=>x.length))===13);
 await pg.fill('#piBody [data-pp="0.0"][data-k="g"]','600');await pg.keyboard.press('Escape');await pg.waitForSelector('#mAsk');chk('Ungespeichert schließen → Rückfrage',true);
 await pg.click('#mAsk [data-v="save"]');await pg.waitForFunction(id=>myT().items.find(x=>x.id===id).v[0].p[0].g===600,zid);chk('Rückfrage „Speichern“ übernimmt Teilgewicht',true);
 await pg.click('#ptBody [data-act="pi-new"] >> nth=0');await pg.fill('#piT','Ukulele');await pg.fill('#piG','800');await pg.click('#mPackI [data-act="pi-m"][data-v="u"]');await pg.click('#mPackI [data-act="pi-save"]');
 await pg.waitForFunction(()=>myT().items.some(x=>x.t==='Ukulele'&&x.m==='u'&&x.g===800));chk('Neuer Gegenstand nur für Unterkunft',true);
 chk('…erscheint nicht auf der Camping-Liste',!(await pg.evaluate(()=>pMine(cur(),myT(),pE(cur())).some(x=>x.t==='Ukulele'))));
 const uk=await pg.evaluate(()=>myT().items.find(x=>x.t==='Ukulele').id);await pg.click('#ptBody [data-act="pt-mode"][data-v="u"]');await pg.evaluate(()=>document.querySelectorAll('#ptBody details').forEach(d=>d.open=true));
 await pg.click(`#ptBody [data-act="pi-open"][data-id="${uk}"]`);await pg.click('#mPackI [data-act="pi-del"]');await pg.waitForFunction(()=>!myT().items.some(x=>x.t==='Ukulele'));chk('Gegenstand löschen',true);
 await pg.fill('#ptBike','8,6');await pg.press('#ptBike','Tab');await pg.waitForFunction(()=>myT().bike===8.6);chk('Radgewicht in der Vorlage',true);
 await pg.keyboard.press('Escape');await pg.waitForSelector('#mPackT',{state:'hidden'});

 /* Import */
 const f=path.join(os.tmpdir(),'radpack-pack.csv');fs.writeFileSync(f,'Kategorie;Gegenstand;Gewicht (g);Anzahl;Gilt für;Gemeinsam\nKüche;Topf;220;1;Camping;ja\nHygiene;Zahnbürste;20;1;beide;\n');
 await pg.setInputFiles('#filePack',f);await pg.waitForFunction(()=>myT().items.length===2);
 const im=await pg.evaluate(()=>myT().items.map(x=>[x.t,x.c,x.g,x.m,!!x.sh]));chk('CSV-Import ersetzt die Vorlage (nach Rückfrage)',JSON.stringify(im)===JSON.stringify([['Topf','Küche',220,'c',true],['Zahnbürste','Hygiene',20,'b',false]]),im);

 /* Gepacktes Gewicht folgt den Häkchen; erneuter Import behält Kennungen gleichnamiger Gegenstände (Häkchen bleiben) */
 const zb=await pg.evaluate(()=>myT().items.find(x=>x.t==='Zahnbürste').id);let pw0=await pg.evaluate(()=>pStat(cur(),meKey(),myT()).pw);
 await pg.evaluate(id=>packAct('pk-ok',{dataset:{id}},cur()),zb);const pw1=await pg.evaluate(()=>pStat(cur(),meKey(),myT()).pw);
 chk('Häkchen setzen erhöht das gepackte Gewicht (+20 g)',pw1-pw0===20,[pw0,pw1]);
 chk('Anzeige oben: nur Überschrift und gepacktes Gewicht, keine Zeile darunter (8.28)',await pg.evaluate(()=>{PON=true;setSel(null);const st=pStat(cur(),meKey(),myT());return $('#rLbl').textContent==='Packliste · Dein Gepäck'&&$('#rKm').textContent.startsWith(nf(st.pw/1000,1))&&$('#rSide').textContent.trim()===''}));
 chk('Karte zeigt oben rechts nicht mehr Camping/Unterkunft (8.28)',await pg.evaluate(()=>{const m=$('#rail .day.pack .meta');return m.textContent.trim()==='Packliste'&&!m.querySelector('.cd')}));
 const big=await pg.evaluate(()=>{const st=pStat(cur(),meKey(),myT());const keep=JSON.stringify(pE(cur()).ok||{}),sh=JSON.stringify(pSh(cur()));pEdit(cur(),x=>{x.ok={}});pShared(cur(),s=>{(s.items||[]).forEach(i=>delete i.ok);(s.tents||[]).forEach(z=>z.p.forEach(q=>delete q.ok))});packRefresh();PON=true;setSel(null);
  const r0={km:$('#rKm').textContent,card:$('#rail .day.pack .svals b').textContent,side:$('#rSide').textContent,tot:kgTxt(st.w+st.sw)};
  pEdit(cur(),x=>{x.ok=JSON.parse(keep)});cur().pack['*']=JSON.parse(sh);save();packRefresh();setSel(null);const s2=pStat(cur(),meKey(),myT());return Object.assign(r0,{km1:$('#rKm').textContent,card1:$('#rail .day.pack .svals b').textContent,pw:nf(s2.pw/1000,1)})});
 chk('Ohne Häkchen: große Zahl oben und auf der Karte 0,0 kg, kein Gesamtgewicht der Liste',big.km.startsWith('0,0')&&big.card==='0,0'&&!big.side.includes(big.tot)&&big.side.trim()==='',big);
 chk('Mit Häkchen: große Zahl = gepacktes Gewicht',big.km1.startsWith(big.pw)&&big.card1===big.pw,big);
 /* Alle Gewichte nur aus Häkchen; Fahrrad als eigener Eintrag mit dem Rad-Gewicht der Vorlage (8.25) */
 const rad=await pg.evaluate(async()=>{const keep=JSON.stringify(pE(cur()).ok||{}),sh=JSON.stringify(pSh(cur()));pEdit(cur(),x=>{x.ok={}});pShared(cur(),s=>{(s.items||[]).forEach(i=>delete i.ok);(s.tents||[]).forEach(z=>z.p.forEach(q=>delete q.ok))});PV.tab='me';packRender();packRefresh();
  const box=()=>[...document.querySelectorAll('#pkBody .pk-wt b')].map(b=>b.textContent),card=()=>[...document.querySelectorAll('#rail .day.pack .svals b')].map(b=>b.textContent),heads=()=>[...document.querySelectorAll('#pkBody .pk-gh small')].map(b=>b.textContent);
  const r={box0:box(),card0:card(),heads0:heads(),row:!!document.querySelector('#pkBody [data-id="rad_"]'),rowW:(document.querySelector('#pkBody [data-id="rad_"]')||{}).parentElement?.textContent};
  packAct('pk-ok',{dataset:{id:'rad_'}},cur());r.box1=box();r.card1=card();r.n=pStat(cur(),meKey(),myT());r.n={ok:r.n.ok,n:r.n.n,bw:r.n.bw,pw:r.n.pw};
  pEdit(cur(),x=>{x.ok=JSON.parse(keep)});cur().pack['*']=JSON.parse(sh);save();packRender();packRefresh();return r});
 chk('Ohne Häkchen: alle Kästen im Blatt und auf der Karte 0,0 kg',rad.box0.every(x=>x==='0,0 kg')&&rad.card0.every(x=>x==='0,0'),rad);
 chk('Ohne Häkchen: Kategorie-Köpfe zeigen 0,0 kg',rad.heads0.filter(x=>/·/.test(x)).every(x=>/· 0,0 kg$/.test(x)),rad.heads0);
 chk('Fahrrad steht als eigener Eintrag mit Gewicht aus der Vorlage (8,6 kg)',rad.row&&/8,60 kg/.test(rad.rowW),rad);
 chk('Fahrrad abhaken: nur „mit Rad“ steigt um 8,6 kg, Gepäck bleibt 0',rad.box1[0]==='0,0 kg'&&rad.box1[2]==='8,6 kg'&&rad.card1[2]==='8,6'&&rad.n.bw===8600&&rad.n.ok===1,rad);
 fs.writeFileSync(f,'Kategorie;Gegenstand;Gewicht (g);Anzahl;Gilt für;Gemeinsam\nKüche;Topf;220;1;Camping;ja\nHygiene;zahnbürste;25;1;beide;\nHygiene;Zahnseide;5;1;beide;\n');
 await pg.setInputFiles('#filePack',f);await pg.waitForFunction(()=>myT().items.length===3);
 const k2=await pg.evaluate(id=>{const x=myT().items.find(y=>y.t==='zahnbürste');return {same:x.id===id,g:x.g,ok:!!(pE(cur()).ok||{})[id]}},zb);
 chk('Erneuter Import: gleichnamiger Gegenstand behält Kennung und Häkchen, neues Gewicht',k2.same&&k2.g===25&&k2.ok,k2);

 /* Zusammenführen: zwei Personen haken gleichzeitig ab, nehmen verschiedene gemeinsame Sachen */
 const m=await pg.evaluate(()=>{const base={pack:{'a@x.de':{ok:{i1:1}},'*':{items:[{id:'s1',t:'Kocher'},{id:'s2',t:'Pumpe'}]}}};
  const mine=clone(base),th=clone(base);mine.pack['a@x.de'].ok.i2=1;mine.pack['*'].items[0].who='a@x.de';th.pack['b@x.de']={ok:{j1:1}};th.pack['*'].items[1].who='b@x.de';
  CLASH=0;NOBASE=false;const r=merge3(base,mine,th);return {a:Object.keys(r.pack['a@x.de'].ok),b:r.pack['b@x.de']&&Object.keys(r.pack['b@x.de'].ok),w:r.pack['*'].items.map(x=>x.who),c:CLASH}});
 chk('Zusammenführen: Häkchen beider Personen und beide Übernahmen bleiben',m.a.length===2&&m.b&&m.b[0]==='j1'&&m.w.join()==='a@x.de,b@x.de'&&m.c===0,m);

 /* Bereinigung */
 const fx=await pg.evaluate(x=>{const t=fixTrip({id:'q',days:[],pack:{'A@X.DE':{mode:'zz',ok:{'<b>':1,ok1:1},var:{a:'<x>'},add:[{t:x,g:-5,n:1000}]},'*':{items:[{t:x,who:'B@x.de',g:'12'}],tents:[{id:'evil',t:'X'},{id:'z1',t:'MSR',p:[{t:'Teil'}]}]},bad:'x'}});return t.pack},XSS);
 chk('Bereinigung: Schlüssel klein, ungültige Kennungen/Werte verworfen',fx['a@x.de']&&!fx['a@x.de'].mode&&Object.keys(fx['a@x.de'].ok).join()==='ok1'&&!fx['a@x.de'].var&&fx['a@x.de'].add[0].n===99&&fx['a@x.de'].add[0].g===undefined&&fx['*'].tents.length===1&&fx['*'].items[0].who==='b@x.de'&&!fx.bad,fx);
 chk('Kaputte Vorlage aus der Cloud wird bereinigt',await pg.evaluate(()=>{const r=fixPackT({items:[{t:''},{t:'A',v:'x'},5,{t:'B',v:[{t:'V',p:[{t:'P',g:'abc'}]}]}],bike:'999'});return r.items.length===2&&!r.bike&&r.items[1].v[0].p[0].g===undefined}));

 chk('Bereinigung: Stand s nur mit gültigen Zahlen',await pg.evaluate(()=>{const t=fixTrip({id:'q',days:[],pack:{'a@x.de':{s:{n:'5',k:2,w:100.4,p:50,x:'<b>'}},'b@x.de':{s:{n:1,k:9,w:0,p:0}}}});return JSON.stringify(t.pack)==='{"a@x.de":{"s":{"n":5,"k":2,"w":100,"p":50}}}'}));
 /* Konto */
 await pg.evaluate(()=>pgOpen('acct'));chk('Konto: Abschnitt Packliste mit Anzahl',(await pg.textContent('#pgAcct')).includes('Meine Packliste')&&(await pg.getAttribute('#pgAcct [data-act=pk-tpl]','aria-label'))==='Meine Packliste, 3 Gegenstände'&&(await pg.textContent('#pgAcct [data-act=pk-tpl] small'))==='3');
 await pg.evaluate(()=>pgOpen(null));
 /* Abmelden entfernt die Packliste vom Gerät */
 await pg.evaluate(()=>cloudLogout());await pg.waitForFunction(()=>!USER);
 chk('Abmelden: Packliste vom Gerät entfernt, Karte weg',await pg.evaluate(()=>!localStorage.getItem(LS+'-pack')&&!document.querySelector('#rail .day.pack')));
 /* Übernahme: Vorlage steht noch im Profil (vor 8.32) → wird geladen und in packs gespeichert */
 db.packs={u2:{id:'u2',pack:benPack}};db.prof.u1.pack={items:[{id:'m1',t:'Radhose kurz',c:'Radfahrkleidung',m:'b',n:2,g:185}],bike:8.6};db.packUps=0;
 pg=await mk(true,null);await pg.waitForFunction(()=>myT()&&myT().items.length===1&&PK&&!PK.dirty);
 chk('Übernahme aus dem Profil: Vorlage geladen und in packs gespeichert',db.packs.u1&&db.packs.u1.pack.items[0].t==='Radhose kurz'&&db.packUps===1,db.packs.u1);
 /* Anzahl 2 → zwei Zeilen mit eigenem Häkchen (8.32) */
 await pg.click('#rail .day.pack');await pg.waitForSelector('#mPack:not([hidden]) .pk-row[data-id="m1"]');
 let pc=await pg.$$eval('#pkBody .pk-row',x=>x.filter(b=>/Radhose kurz/.test(b.textContent)).map(b=>[b.dataset.id,b.textContent.trim()]));
 chk('Radhose kurz ×2: zwei Zeilen „1/2“ und „2/2“',pc.length===2&&pc[0][0]==='m1'&&pc[1][0]==='m1_p2'&&/1\/2/.test(pc[0][1])&&/2\/2/.test(pc[1][1]),pc);
 await pg.click('#pkBody .pk-row[data-id="m1"]');await pg.waitForFunction(()=>(pE(cur()).ok||{}).m1);
 let ps=await pg.evaluate(()=>{const st=pStat(cur(),meKey(),myT());return {ok:st.L.filter(x=>pE(cur()).ok[x.id]).length,n:st.L.filter(x=>x.bid==='m1').length,pw:st.pw-st.psw,w:st.L.filter(x=>x.bid==='m1').reduce((a,x)=>a+iW(x,{}),0),p2:!!pE(cur()).ok.m1_p2,s:pE(cur()).s}});
 chk('Ein Stück abgehakt: 1 Häkchen, 185 g gepackt, Liste 370 g',ps.pw===185&&ps.w===370&&!ps.p2&&ps.ok===1&&ps.n===2,ps);
 await pg.click('#pkBody .pk-row[data-id="m1_p2"]');await pg.waitForFunction(()=>(pE(cur()).ok||{}).m1_p2);
 ps=await pg.evaluate(()=>{const st=pStat(cur(),meKey(),myT());return st.pw-st.psw});chk('Zweites Stück abgehakt: 370 g',ps===370,ps);
 ps=await pg.evaluate(()=>{const t=cur();pEdit(t,e=>{e.add=[{id:'a9',t:'Socke',c:'Radfahrkleidung',m:'b',n:3,g:20}];e.ok=Object.assign(e.ok||{},{a9:1,a9_p3:1})});packRender();packRefresh();
  const mig={trip:!!pE(t).add,ta:pTA(t,myT()).map(x=>x.t).join()};
  const r=document.querySelectorAll('#pkBody .pk-row[data-id^="a9"]').length;packAct('pk-adel',{dataset:{id:'a9'}},t);return {mig,r,ok:Object.keys(pE(t).ok||{}),ta:pTA(t,myT()).length}});
 chk('Ergänzung aus älterer Fassung (in der Reise) wandert in die private Vorlage',!ps.mig.trip&&ps.mig.ta==='Socke',ps.mig);
 chk('Ergänzung mit Anzahl 3: drei Zeilen, Entfernen löscht alle Häkchen',ps.r===3&&!ps.ok.some(k=>/^a9/.test(k))&&!ps.ta,ps);
 await pg.context().close();
 /* Tabelle packs fehlt noch (SQL nicht ausgeführt): Vorlage aus dem Profil lesbar, Hinweis statt Fehler */
 db.noPacks=true;delete db.packs.u1;
 pg=await mk(true,null);await pg.waitForFunction(()=>myT()&&myT().items.length===1);
 chk('Ohne Tabelle packs: eigene Vorlage aus dem Profil, kein Schreiben ins Profil',!db.profPackUps);
 await pg.context().close();db.noPacks=false;
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
