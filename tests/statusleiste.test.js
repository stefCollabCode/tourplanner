/* Radpack-Test: statusleiste – Farbe der iPhone-Statusleiste folgt hell/dunkel (8.58). Aufruf: node tests/statusleiste.test.js */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8799,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const tc=pg=>pg.evaluate(()=>[...document.querySelectorAll('meta[name="theme-color"]')].map(m=>({c:m.content,m:m.getAttribute('media')})));
 const bg=pg=>pg.evaluate(()=>getComputedStyle(document.body).backgroundColor);
 for(const [sch,want,rgb] of [['dark','#121714','rgb(18, 23, 20)'],['light','#f3efe6','rgb(243, 239, 230)']]){
  const ctx=await b.newContext({viewport:{width:402,height:874},isMobile:true,hasTouch:true,colorScheme:sch});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.route(/nominatim|komoot|amazonaws/,rt=>rt.abort());await pg.goto('http://localhost:8799/');await pg.waitForSelector('#lpage #aEmail');
  const t=await tc(pg);chk(`${sch}: genau ein theme-color ohne media`,t.length===1&&t[0].m===null,t);
  chk(`${sch}: Farbe ${want} = Hintergrund der Seite`,t[0].c===want&&(await bg(pg))===rgb,[t,await bg(pg)]);
  const other=sch==='dark'?'light':'dark';await pg.emulateMedia({colorScheme:other});
  await pg.waitForFunction(w=>document.querySelector('meta[name="theme-color"]').content!==w,want);
  const t2=await tc(pg);chk(`${sch} → ${other}: Farbe wechselt mit`,t2[0].c===(other==='dark'?'#121714':'#f3efe6'),t2);
  chk(`${sch}: keine Skriptfehler`,!errs.length,errs);await ctx.close();
 }
 const man=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
 chk('Manifest ohne feste helle theme_color',!('theme_color' in man),man.theme_color);
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
