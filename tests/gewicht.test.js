/* Radpack-Test: gewicht – Aufruf: node tests/gewicht.test.js (Playwright + Chromium nötig)
   Gewichtseingabe in Gramm (8.27): „1.200“ = 1200 g (Punkt + genau drei Ziffern = Tausendertrenner), Komma = Dezimalzeichen.
   Gilt für Eingabefelder (gIn), Bereinigung der Vorlage (fixPackT) und CSV-Import; kg-Angaben bleiben wie bisher. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8796,async()=>{
 const b=await chromium.launch();const errs=[];
 try{
 const pg=await (await b.newContext()).newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.route(/supabase|nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.goto('http://localhost:8796/');await pg.waitForFunction(()=>typeof gIn==='function'&&typeof packParse==='function');
 const cases=[['1.200',1200],['12.500',12500],['1.200.000',null],['1.200,4',1200],[' 1 200 ',1200],['1.200 ',1200],['1,5',2],['1.5',2],['1.25',1],['250',250],['0,4',0],['12,345',12],
  ['1.2000',1],['abc',null],['',null],['-1.200',null],[350,350],[1.6,2]];
 const got=await pg.evaluate(c=>c.map(([v])=>gIn(v)),cases);
 cases.forEach(([v,w],i)=>chk(`gIn(${JSON.stringify(v)}) = ${w}`,got[i]===w,got[i]));
 const fx=await pg.evaluate(()=>{const r=fixPackT({items:[{t:'Zelt',g:'1.672'},{t:'Topf',v:[{t:'Groß',g:'1.050'},{t:'Set',p:[{t:'Deckel',g:'1.001'}]}]}]});return [r.items[0].g,r.items[1].v[0].g,r.items[1].v[1].p[0].g]});
 chk('Vorlage aus Datei/Cloud: „1.672“ usw. als Gramm mit Tausenderpunkt',JSON.stringify(fx)==='[1672,1050,1001]',fx);
 const csv=await pg.evaluate(()=>packParse('Kategorie;Gegenstand;Gewicht (g);Anzahl;Gilt für;Gemeinsam\nSchlafen;Schlafsack;1.200;1;Camping;\nKüche;Topf;220,5;1;Camping;ja\nZelt;Zelt;1.6 kg;1;Camping;ja\n').items.map(x=>[x.t,x.g]));
 chk('CSV: „1.200“ → 1200 g, „220,5“ → 221 g, „1.6 kg“ bleibt 1600 g',JSON.stringify(csv)==='[["Schlafsack",1200],["Topf",221],["Zelt",1600]]',csv);
 const kg=await pg.evaluate(()=>packParse('Gegenstand;Gewicht (kg)\nRad;1,2\nTasche;0.85\n').items.map(x=>x.g));
 chk('CSV mit Spalte in kg: Punkt bleibt Dezimalzeichen',JSON.stringify(kg)==='[1200,850]',kg);
 }catch(e){bad++;console.log('❌ Abbruch',e.message)}
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
