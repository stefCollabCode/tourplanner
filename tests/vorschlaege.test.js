/* Radpack-Test: vorschlaege – Aufruf: node tests/vorschlaege.test.js (Playwright + Chromium nötig)
   8.49: Packliste selbst zusammenstellen – alle Überschriften auch leer, Vorschläge zum Antippen (mehrere auf einmal, ohne Gewichte),
   Suche auch unter anderen Überschriften, eigenes Eintragen, nur diese Reise, Camping/Unterkunft, eigene Überschriften bleiben, Startliste ohne Gewichte. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'neu@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const trip={id:'p1',name:'Neutour',start:iso(30),persons:3,tent:true,tents:1,days:[{id:'d0',type:'ride',from:'A',to:'B',km:50}]};
const db={trip:JSON.parse(JSON.stringify(trip)),ver:1,packs:{}};
const handler=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:'p1',data:db.trip,version:db.ver,owner:'u0'}]);
 if(q.table==='trips'&&q.op==='update'){db.trip=q.payload.data;db.ver++;return out([{version:db.ver}])}
 if(q.table==='trip_members'&&q.op==='select')return out([{trip_id:'p1',email:me.email,created_at:'2026-01-01T00:00:00Z',invited_by:'u0'}]);
 if(q.table==='packs'&&q.op==='select')return out(Object.values(db.packs).filter(x=>x.id===q.user.id));
 if(q.table==='packs'&&q.op==='upsert'){const p=q.payload;if(p.id!==q.user.id)return out(null,{message:'rls'});db.packs[p.id]=Object.assign({},p);return out(null)}
 if(q.table==='profiles'&&q.op==='select')return out([{id:'u1',email:me.email,nick:'Neu'}]);
 return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8811,async()=>{
 const b=await chromium.launch();const errs=[];
 const mk=async()=>{const pg=await (await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('dialog',d=>d.accept());
  await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(([l,t])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}));localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},[me,trip]);
  await pg.goto('http://localhost:8811/');await pg.waitForFunction(()=>document.querySelector('#rail .day.pack')&&AUTHOK);return pg};
 const chips=pg=>pg.$$eval('#paS .pk-sg button',x=>x.map(b=>b.textContent.trim()));
 try{
 let pg=await mk();
 /* Startliste ohne Gewichte und ohne Marken */
 const ps=await pg.evaluate(()=>{const T=pStartTpl(),w=T.items.filter(x=>x.g!=null||(x.v||[]).some(v=>v.g!=null||(v.p||[]).some(p=>p.g!=null)));return {w:w.map(x=>x.t),s:JSON.stringify(PSTART)}});
 chk('Ganze Startliste ohne Gewichte',!ps.w.length,ps.w);chk('Startliste ohne Markennamen (Zelte, Rücklichter)',!/MSR|Durston|Leyzine|Sigma|TWIN/.test(ps.s));
 chk('Startliste: Zelt bleibt teilbar (Teile ohne Gewicht)',await pg.evaluate(()=>{const z=pStartTpl().items.find(x=>x.t==='Zelt');return !!(z&&z.sh&&pTent(z)&&z.v[0].p.length>=4)}));
 /* Vorschläge: eindeutig, ohne Gewichte */
 const sg=await pg.evaluate(()=>{const L=pSug(),k=L.map(x=>pNorm(x.t));return {n:L.length,dup:k.length-new Set(k).size,g:L.some(x=>'g' in x||'v' in x),zip:L.some(x=>x.t==='Zip-off-Hose'),cats:[...new Set(L.map(x=>x.c))].every(c=>PCAT.includes(c))}});
 chk('Vorschläge ohne doppelte Namen und ohne Gewichte',sg.n>140&&!sg.dup&&!sg.g,sg);chk('Ergänzung aus Alberts Liste (Zip-off-Hose) dabei, nur Standard-Überschriften',sg.zip&&sg.cats,sg);

 await pg.click('#rail .day.pack');await pg.waitForSelector('#mPack:not([hidden]) .pk-empty');
 const btn=await pg.$$eval('#pkBody .pk-empty button',x=>x.map(b=>b.textContent.trim()));
 chk('Ohne Vorlage: zuerst „Selbst zusammenstellen“, dann ganzer Vorschlag, Datei',btn.join('|')==='Selbst zusammenstellen|Ganzen Vorschlag laden|Aus Datei laden',btn);
 await pg.click('#pkBody [data-act="pk-blank"]');await pg.waitForSelector('#pkBody .pk-grp.pk-e');
 const hd=await pg.$$eval('#pkBody .pk-grp.pk-e .lbl',x=>x.map(e=>e.textContent));
 chk('Leere Liste zeigt alle Überschriften mit „+ Hinzufügen“',await pg.evaluate(()=>PCAT.length)===hd.length&&(await pg.$$('#pkBody .pk-e [data-act="pk-add"]')).length===hd.length,hd);
 chk('Kein Hinweis „steht noch nichts“ bei der Liste mit Überschriften',!(await pg.textContent('#pkBody')).includes('steht noch nichts'));

 /* Radkleidung: mehrere antippen */
 await pg.click('#pkBody .pk-e [data-c="Radkleidung"]');await pg.waitForSelector('#mPackAdd:not([hidden]) #paS .pk-sg');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');
 chk('Blatt trägt den Namen der Überschrift',(await pg.textContent('#paTitle'))==='Radkleidung');
 let c=await chips(pg);chk('Vorschläge der Überschrift sichtbar (Helm, Radhose kurz)',c.includes('Helm')&&c.includes('Radhose kurz')&&!c.includes('Zahnbürste'),c);
 chk('Keine Gewichte im Blatt',!/\d\s?g\b|kg/.test(await pg.textContent('#paS')));
 for(const t of ['Helm','Radhose kurz','Windjacke'])await pg.click(`#paS button:text-is("${t}")`);
 chk('Knopf zählt mit („3 hinzufügen“)',(await pg.textContent('#mPackAdd [data-act="pa-save"]')).trim()==='3 hinzufügen');
 await pg.click('#paS button:text-is("Windjacke")');chk('Nochmal antippen wählt ab („2 hinzufügen“)',(await pg.textContent('#mPackAdd [data-act="pa-save"]')).trim()==='2 hinzufügen');
 chk('Eigenes-Felder ohne Eingabe verborgen',await pg.$eval('#paOwn',e=>e.hidden));
 await pg.click('#mPackAdd [data-act="pa-save"]');await pg.waitForFunction(()=>myT().items.length===2);
 let it=await pg.evaluate(()=>myT().items.map(x=>[x.t,x.c,x.n,x.m,x.g===undefined]));
 chk('Ausgewähltes landet in der Vorlage unter Radkleidung, ohne Gewicht, Anzahl aus dem Vorschlag',JSON.stringify(it)===JSON.stringify([['Helm','Radkleidung',1,'b',true],['Radhose kurz','Radkleidung',2,'b',true]]),it);
 await pg.waitForFunction(()=>!PK.dirty);chk('Vorlage privat gespeichert (packs)',db.packs.u1&&db.packs.u1.pack.items.length===2);
 chk('Liste zeigt Radkleidung mit den Sachen, andere Überschriften weiter leer',await pg.evaluate(()=>{const g=[...document.querySelectorAll('#pkBody .pk-grp')].find(x=>/Radkleidung/.test(x.textContent));return g&&!g.classList.contains('pk-e')&&/Helm/.test(g.textContent)&&document.querySelectorAll('#pkBody .pk-e').length===PCAT.length-1}));

 /* Schon vorhandenes wird nicht mehr vorgeschlagen */
 await pg.click('#pkBody [data-act="pk-add"][data-c="Radkleidung"]');await pg.waitForSelector('#mPackAdd:not([hidden]) #paS .pk-sg');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');c=await chips(pg);
 chk('Schon auf der Liste: nicht mehr vorgeschlagen',!c.includes('Helm')&&c.includes('Windjacke'),c);
 /* Suche über alle Überschriften + eigenes */
 await pg.fill('#paT','schuh');await pg.waitForFunction(()=>/Unter anderen/.test($('#paS').textContent));
 c=await chips(pg);chk('Suche findet hier (Radschuhe) und unter anderen Überschriften (Schuhe, Überschuhe)',c.includes('Radschuhe')&&c.includes('Schuhe')&&c.includes('Überschuhe'),c);
 chk('Suche bietet „als eigenes“ an, ohne Auswahl schon aktiv',c.some(x=>/„schuh“ als eigenes/.test(x))&&!(await pg.$eval('#paOwn',e=>e.hidden)),c);
 await pg.click('#paS button:text-is("Überschuhe")');
 chk('Mit Auswahl ist „als eigenes“ aus (nicht versehentlich mit hinzugefügt)',await pg.$eval('#paOwn',e=>e.hidden)&&(await pg.textContent('#mPackAdd [data-act="pa-save"]')).trim()==='Hinzufügen');
 await pg.click('#paS button.own');chk('„als eigenes“ antippen schaltet dazu („2 hinzufügen“)',!(await pg.$eval('#paOwn',e=>e.hidden))&&(await pg.textContent('#mPackAdd [data-act="pa-save"]')).trim()==='2 hinzufügen');
 await pg.fill('#paT','Schuhbeutel');await pg.fill('#paG','40');await pg.click('#mPackAdd [data-act="pa-save"]');
 await pg.waitForFunction(()=>myT().items.length===4);it=await pg.evaluate(()=>myT().items.slice(2).map(x=>[x.t,x.c,x.g]));
 chk('Suchtreffer kommt unter seine Überschrift, Eigenes mit Gewicht',JSON.stringify(it)===JSON.stringify([['Überschuhe','Regensachen',null],['Schuhbeutel','Radkleidung',40]]).replace('null','"x"').replace('"x"','null')||it[0][0]==='Überschuhe'&&it[0][1]==='Regensachen'&&it[1][0]==='Schuhbeutel'&&it[1][2]===40,it);
 /* Genau getippter Vorschlag ohne Antippen */
 await pg.click('#pkBody [data-act="pk-add"][data-c="Hygiene"]');await pg.waitForSelector('#mPackAdd:not([hidden])');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');await pg.fill('#paT','zahnbürste');await pg.click('#mPackAdd [data-act="pa-save"]');
 await pg.waitForFunction(()=>myT().items.some(x=>x.t==='Zahnbürste'));chk('Getippter Name eines Vorschlags wird zum Vorschlag (eine Schreibweise)',await pg.evaluate(()=>myT().items.filter(x=>pNorm(x.t)==='zahnbürste').length===1));
 await pg.click('#pkBody [data-act="pk-add"][data-c="Hygiene"]');await pg.waitForSelector('#mPackAdd:not([hidden])');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');await pg.fill('#paT','Zahnbürste');
 chk('Schon vorhanden: Hinweis statt doppelt',(await pg.textContent('#paS')).includes('steht schon auf deiner Liste')&&await pg.$eval('#paOwn',e=>e.hidden));
 await pg.click('#mPackAdd [data-act="pa-save"]');chk('… und Hinzufügen fügt nichts doppelt ein',await pg.evaluate(()=>myT().items.filter(x=>pNorm(x.t)==='zahnbürste').length===1&&!$('#mPackAdd').hidden));
 await pg.evaluate(()=>{closeM('mPackAdd');PA=null});
 /* Camping-Sachen und gemeinsame */
 await pg.click('#pkBody [data-act="pk-add"][data-c="Ausrüstung"]');await pg.waitForSelector('#mPackAdd:not([hidden]) #paS .pk-sg');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');c=await chips(pg);
 chk('Camping-Reise: Schlafsack und Zelt vorgeschlagen',c.includes('Schlafsack')&&c.includes('Zelt'),c);
 await pg.click('#paS button:text-is("Schlafsack")');await pg.click('#paS button:text-is("Hammer")');await pg.click('#mPackAdd [data-act="pa-save"]');
 await pg.waitForFunction(()=>myT().items.some(x=>x.t==='Hammer'));it=await pg.evaluate(()=>myT().items.filter(x=>x.c==='Ausrüstung').map(x=>[x.t,x.m,!!x.sh]));
 chk('Camping-Vorschläge behalten „nur Camping“, gemeinsame bleiben gemeinsam',JSON.stringify(it)===JSON.stringify([['Schlafsack','c',false],['Hammer','c',true]]),it);
 await pg.click('#pkBody .pk-mode [data-v="u"]');await pg.waitForFunction(()=>pE(cur()).mode==='u');
 await pg.click('#pkBody [data-act="pk-add"][data-c="Ausrüstung"]');await pg.waitForSelector('#mPackAdd:not([hidden])');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');c=await chips(pg);
 chk('Unterkunft: keine Camping-Vorschläge (Isomatte)',!c.includes('Isomatte')&&c.includes('Fahrradschloss'),c);
 /* nur diese Reise */
 await pg.click('#paS button:text-is("Fahrradschloss")');await pg.uncheck('#paTpl');await pg.click('#mPackAdd [data-act="pa-save"]');
 await pg.waitForFunction(()=>pTA(cur(),myT()).some(x=>x.t==='Fahrradschloss'));chk('Ohne Häkchen: Vorschlag nur für diese Reise',!(await pg.evaluate(()=>myT().items.some(x=>x.t==='Fahrradschloss'))));
 await pg.click('#pkBody [data-act="pk-add"][data-c="Ausrüstung"]');await pg.waitForSelector('#mPackAdd:not([hidden])');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');c=await chips(pg);
 chk('Reise-Ergänzung wird auch nicht mehr vorgeschlagen',!c.includes('Fahrradschloss'),c);await pg.evaluate(()=>{closeM('mPackAdd');PA=null});
 /* Sicherheit: Eingabe nur als Text */
 await pg.click('#pkBody [data-act="pk-add"][data-c="Werkzeug"]');await pg.waitForSelector('#mPackAdd:not([hidden])');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');await pg.fill('#paT','<img src=x onerror="window.__x=1">');
 chk('Suche zeigt Eingabe nur als Text',await pg.evaluate(()=>!document.querySelector('#paS img')&&!window.__x));await pg.evaluate(()=>{closeM('mPackAdd');PA=null});
 await pg.context().close();

 /* Eigene Überschriften (ältere Vorlage): keine leeren Standard-Überschriften, Vorschläge passend zugeordnet */
 db.packs.u1={id:'u1',pack:{items:[{id:'a1',t:'Helm',c:'Radfahrkleidung',m:'b',n:1,g:300},{id:'a2',t:'Handy',c:'Elektroausrüstung',m:'b',n:1,g:200}]}};
 pg=await mk();await pg.waitForFunction(()=>myT()&&myT().items.length===2);await pg.click('#rail .day.pack');await pg.waitForSelector('#mPack:not([hidden]) .pk-list');
 chk('Eigene Überschriften: keine leeren Standard-Überschriften',!(await pg.$('#pkBody .pk-e')));
 await pg.click('#pkBody [data-act="pk-add"][data-c="Radfahrkleidung"]');await pg.waitForSelector('#mPackAdd:not([hidden]) #paS .pk-sg');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');c=await chips(pg);
 chk('Eigene Überschrift „Radfahrkleidung“ bekommt Radkleidung-Vorschläge (ohne Helm)',c.includes('Windjacke')&&!c.includes('Helm'),c);
 await pg.click('#paS button:text-is("Windjacke")');await pg.fill('#paT','powerb');await pg.waitForSelector('#paS button:text-is("Powerbank")');await pg.click('#paS button:text-is("Powerbank")');await pg.click('#mPackAdd [data-act="pa-save"]');
 await pg.waitForFunction(()=>myT().items.length===4);it=await pg.evaluate(()=>myT().items.slice(2).map(x=>[x.t,x.c]));
 chk('Zuordnung zu eigenen Überschriften (Windjacke → Radfahrkleidung, Powerbank → Elektroausrüstung)',JSON.stringify(it)===JSON.stringify([['Windjacke','Radfahrkleidung'],['Powerbank','Elektroausrüstung']]),it);
 /* Gemeinsame Sache unverändert */
 await pg.click('#pkBody [data-act="pk-tab"][data-v="sh"]');await pg.click('#pkBody [data-act="pk-add-sh"]');await pg.waitForSelector('#mPackAdd:not([hidden]) #paG');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.id==='paT');
 chk('„+ Gemeinsame Sache“ weiter mit Name und Gewicht, ohne Vorschläge',!(await pg.$('#paS'))&&(await pg.textContent('#paTitle'))==='Gemeinsame Sache');
 await pg.fill('#paT','Kettenpeitsche');await pg.fill('#paG','150');await pg.click('#mPackAdd [data-act="pa-save"]');
 await pg.waitForFunction(()=>(pSh(cur()).items||[]).some(x=>x.t==='Kettenpeitsche'&&x.g===150));chk('Gemeinsame Sache gespeichert',true);
 await pg.context().close();
 chk('Keine Skriptfehler',!errs.length,errs);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
