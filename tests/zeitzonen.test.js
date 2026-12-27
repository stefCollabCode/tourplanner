/* Radpack-Test: zeitzonen – Aufruf: node tests/zeitzonen.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const os=require('os');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8770,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
 const places=[['Lissabon','Portugal',38.72,-9.14],['London','Vereinigtes Königreich',51.51,-0.13],['Berlin','Deutschland',52.52,13.40],['Las Palmas','Spanien',28.12,-15.43],['Denver','Vereinigte Staaten',39.74,-104.99]];
 const trip={id:'tz1',name:'TZ',start:'2027-06-21',persons:3,rooms:2,tent:true,tents:2,go:'08:30',days:places.map(([n,c,la,lo])=>({type:'ride',from:'X',to:n,country:c,km:50,min:240,eLat:la,eLng:lo,sLat:la,sLng:lo})).concat([{type:'ride',from:'a',to:'b',km:1}])};
 fs.writeFileSync(path.join(os.tmpdir(),'tz.json'),JSON.stringify(trip));
 const run=async tzid=>{const ctx=await b.newContext({timezoneId:tzid});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('dialog',d=>d.accept());
  await pg.route(/nominatim|komoot|amazonaws|supabase\.co/,rt=>rt.abort());await pg.goto('http://localhost:8770/');await pg.waitForFunction(()=>typeof S!=='undefined'&&typeof render==='function');await pg.setInputFiles('#fileImp',path.join(os.tmpdir(),'tz.json'));
  await pg.waitForFunction(()=>S.trips.some(t=>t.id==='tz1')&&document.querySelectorAll('#rail .day .sunk .r').length>=5);
  const r=await pg.evaluate(()=>[...document.querySelectorAll('#rail .day.ride')].slice(0,5).map(c=>({to:c.querySelector('.dest').textContent,l:c.querySelector('.sunk .l')?.textContent,r:c.querySelector('.sunk .r')?.textContent,z:(c.querySelector('.sunz')?.textContent||'').trim(),t:c.querySelector('.sunl')?.title||''})));
  return {pg,r,errs}};
 const g=await run('Europe/Berlin');console.log('Gerät in Deutschland:');g.r.forEach(x=>console.log('  ',x.to.padEnd(10),x.l,x.r,x.z||x.t));
 const v=x=>x.replace(/[^\d:]/g,'');
 // Erwartung (21.06.2027, Ortszeit, Toleranz ±3 min): Lissabon 06:12/21:05, London 04:43/21:21, Berlin 04:43/21:33, Las Palmas 07:10/21:08
 const near=(s,e)=>{const [h,m]=v(s).split(':').map(Number),[eh,em]=e.split(':').map(Number);return Math.abs(h*60+m-(eh*60+em))<=3};
 const exp={Lissabon:['6:12','21:05'],London:['4:43','21:21'],Berlin:['4:43','21:33'],'Las Palmas':['7:05','21:01']};
 for(const x of g.r)if(exp[x.to])chk(`${x.to}: Sonnenauf-/untergang in Ortszeit`,near(x.l,exp[x.to][0])&&near(x.r,exp[x.to][1]),[x.l,x.r]);
 const den=g.r.find(x=>x.to==='Denver');chk('USA vom deutschen Gerät: ungefähre Ortszeit statt Unsinn',/ungefähre Ortszeit/.test(den.z)&&near(den.l,'4:33')&&near(den.r,'19:32'),den);
 chk('Berlin auf deutschem Gerät: kein Zeitzonen-Hinweis',!g.r.find(x=>x.to==='Berlin').z);
 const ny=await run('America/New_York');const nb=ny.r.find(x=>x.to==='Berlin');chk('Gerät in New York: Berlin trotzdem in Berliner Zeit',near(nb.l,'4:43')&&near(nb.r,'21:33'),nb);
 // Vorgaben für neue Reise
 const pg=g.pg;const wiz=async()=>{await pg.click('.tabs a[data-pg=trips]');await pg.click('#pgTrips [data-act=new]');await pg.waitForSelector('#mWiz:not([hidden]) #wPers');await pg.waitForFunction(()=>document.activeElement&&document.activeElement.closest('#mWiz')&&document.activeElement.matches('input,select,textarea'))};await wiz();chk('Neue Reise übernimmt Werte der aktuellen Reise',(await pg.inputValue('#wPers'))==='3'&&(await pg.inputValue('#wRooms'))==='2'&&(await pg.inputValue('#wTent'))==='ja'&&(await pg.inputValue('#wGo'))==='08:30');
 await pg.fill('#wName','Zweite');await pg.fill('#wPers','5');await pg.selectOption('#wTent','nein');await pg.click('#wSave');
 await pg.waitForFunction(()=>document.getElementById('mWiz').hidden&&S.prefs&&S.prefs.persons===5&&S.trips.length===2);
 await pg.evaluate(()=>{S.active='tz1';render()});await wiz();
 chk('Danach: Werte der zuletzt gespeicherten Reise',(await pg.inputValue('#wPers'))==='5'&&(await pg.inputValue('#wTent'))==='nein',[await pg.inputValue('#wPers'),await pg.inputValue('#wTent')]);
 await pg.keyboard.press('Escape');await pg.waitForFunction(()=>document.getElementById('mWiz').hidden);await pg.reload();await pg.waitForFunction(()=>typeof S!=='undefined'&&S.trips.length===2);await wiz();chk('Vorgaben bleiben nach Neuladen',(await pg.inputValue('#wPers'))==='5');
 const fresh=await (await b.newContext()).newPage();await fresh.route(/nominatim|komoot|amazonaws|supabase\.co/,rt=>rt.abort());await fresh.goto('http://localhost:8770/');await fresh.waitForFunction(()=>typeof AUTHOK!=='undefined');await fresh.evaluate(()=>wizOpen('new'));await fresh.waitForSelector('#mWiz:not([hidden]) #wPers');
 chk('Ganz ohne Reisen: 2 Personen, 1 Zimmer',(await fresh.inputValue('#wPers'))==='2'&&(await fresh.inputValue('#wRooms'))==='1');
 chk('Keine Skriptfehler',!g.errs.length&&!ny.errs.length,[g.errs,ny.errs]);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
