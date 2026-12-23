/* Radpack-Test: listen – Aufruf: node tests/listen.test.js (Playwright + Chromium nötig)
   8.65 Listenzeilen im Apple-Stil (Konto, Reise-Menü, Gefahrene Tour) und Schalter statt Häkchen-Feld in der Packliste. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const me={id:'u1',email:'anna@example.org'};let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};
const iso=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
const trip={id:'z1',name:'Ostsee',start:iso(-1),persons:2,days:[{id:'d0',type:'ride',from:'A',to:'B',km:50}]};
const items=[{id:'a',t:'Zelt',c:'Schlafen',m:'b',n:1},{id:'b',t:'Kocher',c:'Küche',m:'b',n:1},{id:'c',t:'Löffel',c:'Küche',m:'b',n:1}];
const db=async s=>{const q=JSON.parse(s),out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'&&q.op==='select')return out([{id:'z1',data:trip,version:1,owner:'u1'}]);
 if(q.table==='trip_members'&&q.op==='select')return out([]);
 if(q.table==='profiles'&&q.op==='select')return out([{id:'u1',email:me.email,nick:'Speiche',fig:{j:'rosa'}}]);
 if(q.table==='packs'&&q.op==='select')return out([{id:'u1',pack:{items}}]);
 if(q.op==='update')return out([{version:2}]);return out(null)};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8792,async()=>{
 const b=await chromium.launch();const errs=[];
 for(const sc of ['light','dark']){
  const pg=await (await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:sc})).newPage();pg.on('pageerror',e=>errs.push(e.message));
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
  await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(l=>{localStorage.setItem('fake-sb-session',JSON.stringify({user:l}))},me);
  await pg.goto('http://localhost:8792/');await pg.waitForFunction(()=>S.trips.length===1&&USER&&myT());
  await pg.evaluate(()=>pgOpen('acct'));await pg.waitForSelector('#pgAcct:not([hidden]) [data-act=pk-tpl]');
  const R=await pg.evaluate(()=>{const rgb=c=>{const k=document.createElement('canvas').getContext('2d');k.fillStyle=c;k.fillRect(0,0,1,1);return [...k.getImageData(0,0,1,1).data].slice(0,3)},
   L=c=>{const v=c.map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]},cr=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
   const row=document.querySelector('#pgAcct [data-act=pk-tpl]'),ic=row.querySelector('svg:not(.chev)'),cs=getComputedStyle(ic),r2=row.nextElementSibling,sep=getComputedStyle(r2,'::before');
   const rows=[...document.querySelectorAll('#pgAcct .row')];
   return {w:getComputedStyle(row).fontWeight,fs:parseFloat(getComputedStyle(row).fontSize),bg:cs.backgroundColor,fg:cs.color,con:cr(rgb(cs.backgroundColor),rgb(cs.color)),rad:parseFloat(cs.borderRadius),
    sepL:parseFloat(sep.left),txtL:row.querySelector('small').getBoundingClientRect().left>0,txt:row.textContent,lbl:row.getAttribute('aria-label'),
    minH:Math.min(...rows.filter(x=>x.checkVisibility()).map(x=>x.getBoundingClientRect().height)),border:getComputedStyle(document.querySelector('#pgAcct .box')).borderTopWidth}});
  chk(sc+': Zeilen in normaler Schrift, 17 pt',R.w==='400'&&R.fs===17,R);
  chk(sc+': Symbol in grüner Kachel (#3c8660), weißes Symbol, Kontrast ≥ 3:1',R.bg==='rgb(60, 134, 96)'&&R.fg==='rgb(255, 255, 255)'&&R.con>=3&&R.rad>=6,R);
  chk(sc+': Trennlinie beginnt beim Text, Gruppe ohne Rahmen',R.sepL===60&&R.border==='0px',R);
  chk(sc+': „Meine Packliste“ zeigt die Zahl, VoiceOver liest „3 Gegenstände“',/Meine Packliste3/.test(R.txt)&&R.lbl==='Meine Packliste, 3 Gegenstände',R);
  chk(sc+': Zeilen mindestens 44 pt hoch',R.minH>=44,R.minH);
  // Antippen hinterlegt die Zeile grau
  const act=await pg.evaluate(()=>{const s=[...document.styleSheets].flatMap(x=>{try{return [...x.cssRules]}catch(e){return []}}).map(r=>r.cssText).join('\n');return /\.row:active/.test(s)});
  chk(sc+': Zeile reagiert sichtbar auf Druck',act);
  // Reise-Menü: Löschen in roter Kachel
  await pg.evaluate(()=>tsOpen('z1'));await pg.waitForSelector('#tsBody .row.danger');
  const del=await pg.evaluate(()=>{const ic=document.querySelector('#tsBody .row.danger svg:not(.chev)'),d=getComputedStyle(document.documentElement).getPropertyValue('--danger').trim(),k=document.createElement('canvas').getContext('2d');k.fillStyle=d;return [getComputedStyle(ic).backgroundColor,k.fillStyle,document.querySelector('#tsBody .row:not(.danger) svg:not(.chev)')&&getComputedStyle(document.querySelector('#tsBody .row:not(.danger) svg:not(.chev)')).backgroundColor]});
  const hex=c=>'#'+c.match(/\d+/g).slice(0,3).map(x=>(+x).toString(16).padStart(2,'0')).join('');
  chk(sc+': Reise-Menü: grüne Kacheln, Löschen rot',del[2]==='rgb(60, 134, 96)'&&hex(del[0])===del[1],del);
  await pg.evaluate(()=>closeM('mTrip'));
  // Gefahrene Tour nutzt dieselben Zeilen
  await pg.evaluate(()=>{pgOpen(null);gdOpen(0)});await pg.waitForSelector('#gdBody .row');
  chk(sc+': Gefahrene Tour: Zeilen mit Kachel',await pg.$eval('#gdBody .row svg:not(.chev)',e=>getComputedStyle(e).backgroundColor==='rgb(60, 134, 96)'));
  await pg.evaluate(()=>closeM('mDone'));
  // Schalter in der Packliste
  await pg.evaluate(()=>{packOpen();paOpen('',false)});await pg.waitForSelector('#paTpl');
  const sw=async id=>pg.$eval(id,e=>{const s=getComputedStyle(e),k=getComputedStyle(e,'::before'),r=e.getBoundingClientRect(),l=e.closest('label').getBoundingClientRect();return {role:e.getAttribute('role'),w:r.width,h:r.height,on:e.checked,bg:s.backgroundColor,knob:k.transform,right:r.right>l.right-2,lh:l.height,app:s.appearance}});
  let s=await sw('#paTpl');chk(sc+': „Auch in meine Vorlage“ ist ein Schalter (51 × 31, rechts, an, grün)',s.role==='switch'&&s.w===51&&s.h===31&&s.right&&s.on&&s.bg==='rgb(60, 134, 96)'&&s.app==='none'&&s.lh>=44,s);
  await pg.click('#mPackAdd label.chk');await pg.waitForFunction(()=>{const e=document.getElementById('paTpl');return !e.checked&&getComputedStyle(e,'::before').transform==='none'&&!e.getAnimations({subtree:true}).length});s=await sw('#paTpl');chk(sc+': Antippen der Zeile schaltet aus, Knopf nach links',!s.on&&s.knob==='none'&&s.bg!=='rgb(60, 134, 96)',s);
  chk(sc+': Hinweis nennt „Ausgeschaltet“',/Ausgeschaltet nur für diese Reise/.test(await pg.textContent('#mPackAdd')));
  await pg.evaluate(()=>closeM('mPackAdd'));await pg.evaluate(()=>piOpen(null,'Küche'));await pg.waitForSelector('#piSh');
  s=await sw('#piSh');chk(sc+': „Gemeinsam“ ist ein Schalter, aus',s.role==='switch'&&!s.on&&s.w===51,s);
  await pg.click('#piSh');await pg.waitForFunction(()=>{const e=document.getElementById('piSh');return e.checked&&!e.getAnimations({subtree:true}).length&&/, 20, 0\)/.test(getComputedStyle(e,'::before').transform)});s=await sw('#piSh');chk(sc+': Gemeinsam an: Knopf rechts',s.on&&/matrix\(1, 0, 0, 1, 20, 0\)/.test(s.knob),s);
  await pg.close()}
 // Bewegung reduzieren: Schalter ohne Übergang
 const pg=await (await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})).newPage();
 await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>JSON.stringify({user:me}));
 await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
 await pg.addInitScript(l=>{localStorage.setItem('fake-sb-session',JSON.stringify({user:l}))},me);
 await pg.goto('http://localhost:8792/');await pg.waitForFunction(()=>S.trips.length===1&&USER&&myT());
 await pg.evaluate(()=>{packOpen();paOpen('',false)});await pg.waitForSelector('#paTpl');
 chk('Bewegung reduzieren: Schalter ohne Übergang',await pg.$eval('#paTpl',e=>parseFloat(getComputedStyle(e,'::before').transitionDuration)===0));
 chk('Keine Skriptfehler',!errs.length,errs);console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close()});
