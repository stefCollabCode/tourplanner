/* Radpack-Test: auswahl – Aufruf: node tests/auswahl.test.js (Playwright + Chromium nötig)
   8.67 Segmentierte Auswahl wie bei Apple (gewählt hell und erhaben auf grauer Fläche) und Hauptknopf grün, hell und dunkel. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const trip={id:'a1',name:'A',start:iso(10),days:[{id:'t0',type:'travel',from:'Köln',to:'Lübeck',tix:{ich:{m:'zug',s:'gebucht'}}},{id:'d0',type:'ride',from:'Lübeck',to:'Wismar',km:62}]};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8793,async()=>{
 const b=await chromium.launch();const errs=[];
 for(const sc of ['light','dark']){
  const pg=await (await b.newContext({viewport:{width:390,height:844},colorScheme:sc})).newPage();pg.on('pageerror',e=>errs.push(e.message));
  await pg.route(/nominatim|amazonaws|komoot|supabase/,rt=>rt.abort());
  await pg.addInitScript(t=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},trip);
  await pg.goto('http://localhost:8793/');await pg.waitForFunction(()=>typeof S!=='undefined'&&S.trips.length===1&&document.querySelector('#rail .day'));
  await pg.evaluate(()=>dayOpen(0));await pg.waitForSelector('.tix .seg button[aria-pressed=true]');
  const R=await pg.evaluate(()=>{const rgb=c=>{const k=document.createElement('canvas').getContext('2d');k.fillStyle='#000';k.fillStyle=c;k.fillRect(0,0,1,1);return [...k.getImageData(0,0,1,1).data]},
   L=c=>{const v=c.slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]},cr=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
   const v=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
   const on=document.querySelector('.tix .seg button[aria-pressed=true]'),off=document.querySelector('.tix .seg button[aria-pressed=false]'),seg=on.parentElement,so=getComputedStyle(on);
   const sv=document.querySelector('#mDay .btn.primary'),sb=getComputedStyle(sv);
   return {onBg:rgb(so.backgroundColor),card:rgb(v('--card')),ink:rgb(v('--ink')),onFg:rgb(so.color),sh:so.boxShadow,segBg:rgb(getComputedStyle(seg).backgroundColor),offBg:getComputedStyle(off).backgroundColor,
    onCon:cr(rgb(so.color),rgb(so.backgroundColor)),btn:sb.backgroundColor,btnFg:sb.color,btnCon:cr(rgb(sb.color),rgb(sb.backgroundColor)),btnTxt:sv.textContent}});
  const same=(a,b)=>a.slice(0,3).every((x,i)=>Math.abs(x-b[i])<3);
  if(sc==='light')chk('hell: gewählte Option in Kartenfarbe, nicht dunkel gefüllt',same(R.onBg,R.card)&&!same(R.onBg,R.ink),R);
  else chk('dunkel: gewählte Option heller Grauton, nicht hell gefüllt',L(R.onBg)>L(R.card)&&!same(R.onBg,R.ink),R);
  chk(sc+': gewählte Option mit Schatten (erhaben), Schrift in Textfarbe',R.sh!=='none'&&same(R.onFg,R.ink),R);
  chk(sc+': Fläche dahinter grau (halbdurchsichtig), nicht gewählte ohne eigenen Hintergrund',R.segBg[3]>0&&R.segBg[3]<255&&/rgba\(0, 0, 0, 0\)|transparent/.test(R.offBg),R);
  chk(sc+': Schrift der gewählten Option mit genug Kontrast',R.onCon>=4.5,R.onCon);
  chk(sc+': „Speichern“ grün #377c59 mit weißer Schrift ≥ 4,5:1',R.btnTxt==='Speichern'&&R.btn==='rgb(55, 124, 89)'&&R.btnFg==='rgb(255, 255, 255)'&&R.btnCon>=4.5,R);
  await pg.close()}
 function L(c){const v=c.slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]}
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
