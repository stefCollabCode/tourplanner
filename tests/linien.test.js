/* Radpack-Test: linien (8.79) – Linien der Kennzahlen auf Packliste-, Start- und Zielkarte auf gleicher Höhe, iPhone und Mac, auch bei langem Zielnamen und nach Abhaken.
   Aufruf: node tests/linien.test.js (Playwright + Chromium nötig) */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..'),FAKE=fs.readFileSync(root+'/tests/lib/fake-sb.js','utf8');
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m)};const errs=[];
const me={id:'u1',email:'anna@example.org'};const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const mkT=names=>({id:'r1',name:'Radtour',start:iso(30),persons:2,days:names.slice(1).map((s,i)=>({id:'d'+i,type:'ride',from:names[i],to:s,country:'Frankreich',km:80,up:500,dn:400,min:300}))});let trip;
const handler=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:'r1',data:trip,version:1,owner:'u1'}]);
 if(q.table==='trips'&&q.op==='update')return out([{version:2}]);if(q.table==='trip_members')return out([]);
 if(q.table==='profiles'&&q.op==='select')return out([{id:'u1',email:me.email,fig:null,nick:'Speiche',pack:null}]);
 if(q.table==='packs'&&q.op==='select')return out([{id:'u1',pack:{items:[{id:'a',t:'Zahnbürste',c:'Hygiene',m:'b',n:1,g:20}],bike:12}}]);
 return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8852,async()=>{
 const b=await chromium.launch();
 for(const [nm,names] of [['kurz',['Avranches','Saint-Coulomb','Erquy','Concarneau']],['lang',['Avranches','Saint-Coulomb','Plounéour-Brignogan-Plages']]])for(const [w,h] of [[1292,900],[390,844]]){trip=mkT(names);const pg=await (await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1})).newPage();pg.on('pageerror',e=>errs.push(e.message));
  await pg.exposeFunction('__sb',handler);await pg.exposeFunction('__stor',async()=>JSON.stringify({data:null,error:null}));await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(([l,t])=>{if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('fake-sb-session',JSON.stringify({user:l}));localStorage.setItem('bikepacking-planer-v2',JSON.stringify({v:2,active:t.id,trips:[t],sync:{}}))}},[me,trip]);
  await pg.goto('http://localhost:8852/');await pg.waitForFunction(()=>document.querySelector('#rail .day.pack .svals')&&document.querySelector('#rail .day.ziel')&&AUTHOK);
  const rd=()=>pg.evaluate(()=>['pack','start','ziel'].map(k=>{const c=document.querySelector('#rail .day.'+k),T=c.getBoundingClientRect().top,R=c.querySelector('.svals').getBoundingClientRect();return [Math.round(R.top-T),Math.round(R.bottom-T)]}));
  const same=r=>r.every(x=>Math.abs(x[0]-r[0][0])<=1&&Math.abs(x[1]-r[0][1])<=1);let r=await rd();
  ok(same(r),`${w} px, Zielname ${nm}: obere und untere Linie auf allen drei Karten gleich hoch `+JSON.stringify(r));
  const one=await pg.evaluate(()=>[...document.querySelectorAll('#rail .day.pack .svals,#rail .day.start .svals,#rail .day.ziel .svals')].filter(e=>!e.style.marginTop).length);
  ok(one>=1,`${w} px, ${nm}: die Karte mit dem höchsten Kopf bleibt unverändert`);
  await pg.evaluate(()=>{const t=cur(),k=meKey();t.pack=t.pack||{};t.pack[k]=t.pack[k]||{};t.pack[k].ok={a:1};save();packRefresh()});
  await pg.waitForFunction(()=>/1/.test(document.querySelector('#rail .day.pack .pk-big b').textContent));r=await rd();
  ok(same(r),`${w} px, ${nm}: nach dem Abhaken (Packliste neu gezeichnet) weiter gleich hoch `+JSON.stringify(r));
  await pg.context().close()}
 ok(!errs.length,'keine Skriptfehler '+errs.join(' | '));console.log(`${pass} bestanden, ${fail} fehlgeschlagen`);
 await b.close();srv.close();process.exit(fail?1:0)});
