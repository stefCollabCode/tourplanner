/* Radpack-Test: csvimport – Aufruf: node tests/csvimport.test.js (Playwright + Chromium nötig)
   8.54: Packliste aus Datei robuster: Trennzeichen Tab/;/,/| erkannt, „sep=;“, Titelzeilen vor der Kopfzeile, Spaltennamen wie Artikel/Stück/Stk.,
   Gewicht mit Einheit je Zelle („1.200 g“ = 1200 g), Summenzeilen weg, Kategorie aus verbundenen Zellen, mehrere Gewichtsspalten (Spitzname gewinnt),
   Textkodierung UTF-16/Windows-1252/Mac Roman, klare Meldung bei Numbers/Excel/ZIP/PDF/Reise-Sicherung, Inhalt nur als Text. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'anna@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const db={packs:{},prof:{u1:{id:'u1',email:me.email,fig:null,nick:'Albert',pack:null}}};
const handler=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='packs'&&q.op==='select')return out(Object.values(db.packs).filter(x=>x.id===q.user.id));
 if(q.table==='packs'&&q.op==='upsert'){db.packs[q.payload.id]=Object.assign({},q.payload);return out(null)}
 if(q.table==='profiles'&&q.op==='select'){const cols=(q.cols||'').split(',');return out(Object.values(db.prof).map(p=>Object.fromEntries(cols.map(c=>[c,p[c]]))))}
 if(q.op==='select')return out([]);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8813,async()=>{
 const b=await chromium.launch();const errs=[],dlg=[];
 try{
 const pg=await (await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
 pg.on('dialog',d=>{dlg.push(d.message());d.accept()});
 await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
 await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.addInitScript(l=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}))}},me);
 await pg.goto('http://localhost:8813/');await pg.waitForFunction(()=>typeof USER!=='undefined'&&USER&&USER.id==='u1'&&PROF.u1&&PROF.u1.n==='Albert');
 const P=s=>pg.evaluate(s=>{const r=packRead(s);return r.err?{err:r.err}:{i:r.info,it:r.d.items.map(x=>[x.c,x.t,x.g??null,x.n,x.m,x.sh?1:0])}},s);
 const J=x=>JSON.stringify(x);

 /* ---- Text: Trennzeichen, Kopfzeile, Spaltennamen ---- */
 let r=await P('Kategorie\tGegenstand\tGewicht (g)\tAnzahl\nKüche\tTopf\t220\t1\nSchlafen\tSchlafsack\t1.200\t1\n');
 chk('Tab als Trennzeichen',J(r.it)===J([['Küche','Topf',220,1,'b',0],['Schlafen','Schlafsack',1200,1,'b',0]]),r);
 r=await P('sep=;\nKategorie;Gegenstand;Gewicht (g)\nKüche;Topf;220\n');chk('Erste Zeile „sep=;“ (Excel)',J(r.it)===J([['Küche','Topf',220,1,'b',0]]),r);
 r=await P('Gegenstand|Gewicht\nTopf|220\n');chk('Senkrechter Strich als Trennzeichen',J(r.it)===J([['Sonstiges','Topf',220,1,'b',0]]),r);
 r=await P('Kategorie,Gegenstand,Gewicht (g)\nKüche,"Topf; klein",220\n');chk('Komma als Trennzeichen, Strichpunkt im Namen',J(r.it)===J([['Küche','Topf; klein',220,1,'b',0]]),r);
 r=await P('Name: Steffi;;\nPackliste Sommer;;\n;;\nKategorie;Gegenstand;Gewicht (g)\nKüche;Topf;220\n');chk('Titelzeilen vor der Kopfzeile',J(r.it)===J([['Küche','Topf',220,1,'b',0]]),r);
 r=await P('Kategorie;Artikel;Gewicht;Stück\nKüche;Topf;220;2\n');chk('Spalten „Artikel“ und „Stück“',J(r.it)===J([['Küche','Topf',220,2,'b',0]]),r);
 r=await P('Bereich;Bezeichnung;Gewicht in g;Stk.;Art\nKüche;Topf;220;3;Camping\n');chk('Spalten „Bereich“, „Bezeichnung“, „Stk.“, „Art“',J(r.it)===J([['Küche','Topf',220,3,'c',0]]),r);
 r=await P('Kategorie;Gegenstand;Gewicht (g)\rKüche;Topf;220\r');chk('Zeilenenden nur \\r (alte Mac-Dateien)',J(r.it)===J([['Küche','Topf',220,1,'b',0]]),r);
 r=await P('Gegenstand;Gewicht\n"Topf\nklein";220\n');chk('Zeilenumbruch im Namen wird zum Leerzeichen',J(r.it)===J([['Sonstiges','Topf klein',220,1,'b',0]]),r);
 r=await P('Gegenstand;Gemeinsam\nKocher;x\nZelt;WAHR\nTopf;nein\nPlane;✓\n');chk('Gemeinsam: x, WAHR, ✓ ja – nein nicht',J(r.it.map(x=>x[5]))===J([1,1,0,1]),r);
 r=await P('Gegenstand;Gilt für\nA;Camping\nB;Unterkunft\nC;Hotel\nD;beide\n');chk('Gilt für: Camping/Unterkunft/Hotel/beide',J(r.it.map(x=>x[4]))===J(['c','u','u','b']),r);

 /* ---- Gewicht ---- */
 r=await P('Gegenstand;Gewicht\nA;1.200 g\nB;ca. 1.200 g\nC;1,6 kg\nD;1.6kg\nE;220,5\nF;–\nG;12 Stück\nH;1 200\n');
 chk('Gewicht mit Einheit je Zelle: „1.200 g“ = 1200 g, kg, „ca.“, Strich/Text = ohne',J(r.it.map(x=>x[2]))===J([1200,1200,1600,1600,221,null,null,1200]),r);
 chk('Hinweis zählt Gegenstände ohne Gewicht',r.i.ng===2,r.i);
 r=await P('Gegenstand;Gewicht (kg)\nRad;1,2\nTasche;0.85\nSchloss;900 g\n');chk('Spalte in kg; Zelle mit „g“ gilt trotzdem als Gramm',J(r.it.map(x=>x[2]))===J([1200,850,900]),r);

 /* ---- Tabellen aus Numbers: Abschnitte, Summen, mehrere Personen ---- */
 r=await P('Kategorie;Gegenstand;Gewicht (g)\nSchlafen;;\n;Matte;450\n;Kissen;80\nSchlafen;Summe;530\nKüche;Topf;220\n;Gesamtgewicht;750\n');
 chk('Leere Kategorie erbt die vorige; Summenzeilen übersprungen',J(r.it)===J([['Schlafen','Matte',450,1,'b',0],['Schlafen','Kissen',80,1,'b',0],['Küche','Topf',220,1,'b',0]])&&r.i.sum===2,r);
 r=await P('Kategorie;Gegenstand;Gewicht (g)\nKüche;Topf;220\nKategorie;Gegenstand;Gewicht (g)\nSchlafen;Matte;450\n');chk('Wiederholte Kopfzeile wird kein Gegenstand',J(r.it.map(x=>x[1]))===J(['Topf','Matte']),r);
 r=await P('Kategorie;Gegenstand;Gewicht Steffi;Gewicht Albert\nSchlafen;Schlafsack;1200;900\n');
 chk('Mehrere Gewichtsspalten: die mit dem eigenen Spitznamen (Albert)',r.it[0][2]===900&&r.i.gmore&&r.i.gcol==='Gewicht Albert',r);
 r=await P('Kategorie;Gegenstand;Gewicht 1;Gewicht 2\nSchlafen;Schlafsack;1200;900\n');chk('Mehrere Gewichtsspalten ohne Spitzname: die erste',r.it[0][2]===1200&&r.i.gcol==='Gewicht 1',r);

 /* ---- Fehler mit klarer Meldung ---- */
 r=await P('Topf\nTasse\n');chk('Ohne Spalte „Gegenstand“: Meldung mit Beispiel-Kopfzeile',/fehlt eine Spalte „Gegenstand“/.test(r.err)&&/Kategorie;Gegenstand;Gewicht \(g\)/.test(r.err),r);
 r=await P('Kategorie;Gegenstand;Gewicht\n');chk('Nur Kopfzeile: eigene Meldung',/keine Gegenstände/.test(r.err),r);
 r=await P(JSON.stringify({app:'Radpack',trips:[{id:'a',days:[]}]}));chk('Reise-Sicherung statt Packliste: Meldung',/Sicherung deiner Reisen/.test(r.err),r);

 /* ---- Dateien: Kodierung und fremde Formate (über das echte Dateifeld) ---- */
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radpack-csv-'));let n=0;
 const load=async(name,buf)=>{const f=path.join(dir,name);fs.writeFileSync(f,buf);dlg.length=0;const before=await pg.evaluate(()=>JSON.stringify((myT()||{items:[]}).items.map(x=>x.t)));
  await pg.setInputFiles('#filePack',f);await pg.waitForFunction(b=>dlg0()||JSON.stringify((myT()||{items:[]}).items.map(x=>x.t))!==b,before).catch(()=>{});return pg.evaluate(()=>(myT()||{items:[]}).items.map(x=>[x.c,x.t,x.g??null]))};
 await pg.exposeFunction('dlg0',()=>dlg.length>0);
 const u16=Buffer.concat([Buffer.from([0xFF,0xFE]),Buffer.from('Kategorie\tGegenstand\tGewicht (g)\nKüche\tTöpfchen\t220\n','utf16le')]);
 let it=await load('unicode.txt',u16);chk('UTF-16 (Excel „Unicode-Text“)',J(it)===J([['Küche','Töpfchen',220]]),it);
 const w1252=Buffer.from('Kategorie;Gegenstand;Gewicht (g)\nKüche;Müsli;300\nKörper;Sonnencreme groß;90\n','latin1');
 it=await load('excel.csv',w1252);chk('Windows-1252 (ältere Excel-CSV): Umlaute richtig',J(it)===J([['Küche','Müsli',300],['Körper','Sonnencreme groß',90]]),it);
 const mac=Buffer.from([...Buffer.from('Gegenstand;Gewicht\nM'),0x9F,...Buffer.from('sli;300\nK'),0x9A,...Buffer.from('rbchen;50\n')]);
 it=await load('mac.csv',mac);chk('Mac Roman: Umlaute richtig',J(it.map(x=>x[1]))===J(['Müsli','Körbchen']),it);
 const zip=(names)=>Buffer.concat([Buffer.from([0x50,0x4B,3,4,20,0,0,0]),Buffer.from(names.join('\0'),'latin1'),Buffer.alloc(40)]);
 const cases=[['packliste.numbers',zip(['Index/Document.iwa','Metadata/DocumentIdentifier']),/Numbers-Datei.*Exportieren › CSV/s,'Numbers-Datei (Endung .numbers)'],
  ['packliste.zip',zip(['Index/Document.iwa']),/Numbers-Datei/,'Numbers-Datei ohne Endung erkannt'],['packliste.xlsx',zip(['[Content_Types].xml','xl/workbook.xml']),/Excel-Datei.*CSV UTF-8/s,'Excel-Datei (.xlsx)'],
  ['alt.xls',Buffer.concat([Buffer.from([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1]),Buffer.alloc(64)]),/ältere Excel-Datei/,'Excel 97 (.xls)'],
  ['tabellen.zip',zip(['Camping.csv','Unterkunft.csv']),/ZIP-Archiv mit mehreren Tabellen.*entpacken/s,'ZIP mit mehreren CSV-Tabellen'],
  ['liste.pdf',Buffer.from('%PDF-1.7\n%âãÏÓ\n'),/PDF-Datei/,'PDF'],['bild.png',Buffer.concat([Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,0,0,0,0x0D]),Buffer.alloc(64)]),/kann die App nicht lesen/,'Bild/Binärdatei']];
 const keep=J(await pg.evaluate(()=>myT().items.map(x=>x.t)));
 for(const [nm,buf,re,lbl] of cases){await load(nm,buf);chk('Klare Meldung: '+lbl,dlg.length===1&&re.test(dlg[0])&&J(await pg.evaluate(()=>myT().items.map(x=>x.t)))===keep,dlg)}

 /* ---- Mehrere Gewichtsspalten: Rückfrage nennt die Spalte; Inhalt nur als Text ---- */
 const X='<img src=x onerror="window.__x=1">';
 it=await load('zwei.csv',Buffer.from(`Kategorie;Gegenstand;Gewicht Steffi;Gewicht Albert\nSchlafen;Schlafsack ${X};1.200 g;900 g\n`));
 chk('Rückfrage beim Ersetzen nennt die gewählte Gewichtsspalte',dlg.some(m=>/ersetzen\?/.test(m)&&/Spalte „Gewicht Albert“/.test(m)),dlg);
 chk('Gewicht aus Alberts Spalte übernommen',it.length===1&&it[0][2]===900,it);
 await pg.evaluate(()=>{ptOpen()});await pg.waitForSelector('#mPackT',{state:'visible'});
 chk('HTML im Namen nur als Text',await pg.evaluate(()=>!window.__x&&!document.querySelector('#mPackT img')&&$('#mPackT').textContent.includes('<img')));
 chk('Toast nach dem Laden',await pg.evaluate(()=>/Packliste geladen: 1 Gegenst/.test($('#toast').textContent)));
 fs.rmSync(dir,{recursive:true,force:true});
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
