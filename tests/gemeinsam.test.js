/* Radpack-Test: gemeinsam – Gewichte gemeinsamer Sachen und Zeltteile folgen der Vorlage der Person, die sie eingebracht hat (8.47)
   Aufruf: node tests/gemeinsam.test.js (Playwright + Chromium nötig). Anna hat Kocher und Zelt in ihrer (privaten) Vorlage, Ben trägt einiges davon. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
const U={a:{id:'u1',email:'anna@x.de'},b:{id:'u2',email:'ben@x.de'}};
const pHash=s=>{let h=2166136261;for(const ch of s)h=Math.imul(h^ch.charCodeAt(0),16777619);return 's'+(h>>>0).toString(36)},PRE='z1'+pHash('Hubba');
const tentV=g=>({id:'v1',t:'Hubba',p:[{id:'p1',t:'Innenzelt',g:g},{id:'p2',t:'Gestänge',g:400}]});
const annaT={items:[{id:'k1',t:'Kocher',c:'Küche',m:'b',n:1,g:300,sh:1},{id:'z0',t:'Zelt',c:'Schlafen',m:'c',n:1,sh:1,v:[tentV(900)]},{id:'w1',t:'Werkzeug',c:'Rad',m:'b',n:1,g:250}]};
const benT={items:[{id:'b1',t:'Kocher',c:'Küche',m:'b',n:1,g:500,sh:1}]};
/* Älterer Stand (vor 8.47): Einträge ohne src; „Werkzeug“ von Ben von Hand eingetragen */
const trips={t1:{id:'t1',owner:'u1',version:1,data:{id:'t1',name:'Alpen',start:'2027-06-01',tent:true,tents:1,days:[{type:'ride',from:'A',to:'B',km:10,acc:{}}],
 pack:{'*':{seed:1,items:[{id:'s1',t:'Kocher',g:300,who:'ben@x.de',ok:1},{id:'s2',t:'Werkzeug',g:111,who:'anna@x.de',src:'ben@x.de'}],tents:[{id:'z1',t:'Hubba',p:[{id:PRE+0,t:'Innenzelt',g:900,who:'ben@x.de',ok:1},{id:PRE+1,t:'Gestänge',g:400,who:'anna@x.de'}]}]}}}}};
const members=[{trip_id:'t1',email:'ben@x.de',invited_by:'u1',created_at:'2026-01-01T00:00:00Z'}];
const packs={u1:{id:'u1',pack:annaT},u2:{id:'u2',pack:benT}};
const isMem=(u,id)=>trips[id]&&(trips[id].owner===u.id||members.some(m=>m.trip_id===id&&m.email===u.email));
const f=(q,r)=>q.filters.every(([k,v])=>r[k]===v);
const db=async s=>{const q=JSON.parse(s),u=q.user,out=(d,e=null)=>JSON.stringify({data:d,error:e});
 if(q.table==='trips'){if(q.op==='select')return out(Object.values(trips).filter(t=>isMem(u,t.id)).map(t=>JSON.parse(JSON.stringify(t))));
  if(q.op==='update'){const r=Object.values(trips).filter(t=>isMem(u,t.id)&&f(q,t));r.forEach(t=>{t.data=JSON.parse(JSON.stringify(q.payload.data));t.version++});return out(r.map(t=>({version:t.version})))}}
 if(q.table==='trip_members'&&q.op==='select')return out(members.filter(m=>isMem(u,m.trip_id)&&f(q,m)));
 if(q.table==='packs'&&q.op==='select')return out(Object.values(packs).filter(x=>x.id===u.id).map(x=>JSON.parse(JSON.stringify(x))));
 if(q.table==='packs'&&q.op==='upsert'){const p=q.payload;if(p.id!==u.id)return out(null,{message:'rls'});packs[p.id]=JSON.parse(JSON.stringify(p));return out(null)}
 return out([])};
let pass=0,fail=0;const chk=(m,c,x)=>{c?pass++:fail++;console.log((c?'✅ ':'❌ ')+m+(c?'':' '+JSON.stringify(x)))};
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8767,async()=>{
 const b=await chromium.launch();try{
 const dev=async who=>{const ctx=await b.newContext();const pg=await ctx.newPage();pg.on('pageerror',e=>console.log('ERR',e.message));
  await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',()=>'{}');await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|amazonaws|komoot/,rt=>rt.abort());
  await pg.addInitScript(u=>{if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.clear();localStorage.setItem('fake-sb-session',JSON.stringify({user:u}))}},U[who]);return pg};
 const T1="S.trips.find(x=>x.id==='t1')";
 const sh=()=>trips.t1.data.pack['*'],it=id=>sh().items.find(x=>x.id===id),pt=id=>sh().tents[0].p.find(x=>x.id===id);
 const settle=pg=>pg.waitForFunction(T1=>CST==='ok'&&myT()&&cloudClean(eval(T1))&&!PK.dirty,T1);
 const A=await dev('a');await A.goto('http://localhost:8767/');await A.waitForFunction(()=>S.trips.some(t=>t.id==='t1')&&CST==='ok'&&myT());
 await A.evaluate(()=>render());await settle(A);

 /* 1: Ältere Einträge ohne src: Anna (Vorlage enthält Kocher als gemeinsam und das Zelt) übernimmt sie, Gewichte stimmen schon → nur src kommt dazu */
 chk('Älterer Kocher ohne src: übernimmt Anna, Gewicht bleibt',it('s1').src==='anna@x.de'&&it('s1').g===300,it('s1'));
 chk('Älteres Zelt ohne src: übernimmt Anna',sh().tents[0].src==='anna@x.de',sh().tents[0]);
 chk('Von Hand eingetragenes Werkzeug (src Ben) bleibt bei 111 g, obwohl Anna Werkzeug in der Vorlage hat',it('s2').g===111&&it('s2').src==='ben@x.de',it('s2'));

 /* 2: Anna ändert in ihrer Vorlage Kocher-Gewicht und Innenzelt → Kopie in der Reise zieht nach, Träger und Häkchen bleiben */
 await A.evaluate(()=>{const T=JSON.parse(JSON.stringify(myT()));T.items.find(x=>x.id==='k1').g=420;T.items.find(x=>x.id==='z0').v[0].p[0].g=1100;tplSet(T);packRefresh()});await settle(A);
 chk('Kocher: neues Gewicht 420 g in der Reise',it('s1').g===420,it('s1'));
 chk('Kocher: Ben trägt weiter, Häkchen bleibt',it('s1').who==='ben@x.de'&&it('s1').ok===1,it('s1'));
 chk('Innenzelt: neues Gewicht 1100 g, Träger und Häkchen bleiben',pt(PRE+0).g===1100&&pt(PRE+0).who==='ben@x.de'&&pt(PRE+0).ok===1,pt(PRE+0));
 chk('Gestänge unverändert',pt(PRE+1).g===400&&pt(PRE+1).who==='anna@x.de',pt(PRE+1));

 /* 3: Anzahl 2 in der Vorlage → doppeltes Gewicht; Teil aus dem Zelt entfernt → fällt weg */
 await A.evaluate(()=>{const T=JSON.parse(JSON.stringify(myT()));T.items.find(x=>x.id==='k1').n=2;T.items.find(x=>x.id==='z0').v[0].p.pop();tplSet(T);packRefresh()});await settle(A);
 chk('Kocher Anzahl 2: 840 g',it('s1').g===840,it('s1'));
 chk('Entferntes Zeltteil fällt weg',sh().tents[0].p.length===1&&!pt(PRE+1),sh().tents[0].p);

 /* 4: Ben sieht die neuen Gewichte; seine eigene Vorlage (Kocher 500 g) überschreibt Annas Kopie nicht */
 const B=await dev('b');await B.goto('http://localhost:8767/');await B.waitForFunction(()=>S.trips.some(t=>t.id==='t1')&&CST==='ok'&&myT());
 await B.evaluate(()=>render());await settle(B);
 chk('Ben: Kocher bleibt 840 g aus Annas Vorlage',it('s1').g===840&&it('s1').src==='anna@x.de',it('s1'));
 chk('Ben: Gewicht je Person rechnet mit 840 g + 1100 g',await B.evaluate(T1=>pStat(eval(T1),'ben@x.de',myT()).sw,T1)===1940);

 /* 5: Die Vorlage wird geändert, während eine andere Reise offen ist → beim Öffnen der Reise nachgezogen (auch Stand s) */
 await A.evaluate(()=>{const t2=fixTrip(Object.assign(newTrip(),{name:'Andere',start:'2027-09-01'}));S.trips.push(t2);S.active=t2.id;saveLocal();render()});
 await A.evaluate(()=>{const T=JSON.parse(JSON.stringify(myT()));T.items.find(x=>x.id==='k1').n=1;T.items.find(x=>x.id==='w1').g=260;tplSet(T);packRefresh()});
 chk('Andere Reise offen: Kopie in Alpen noch alt',await A.evaluate(T1=>eval(T1).pack['*'].items.find(x=>x.id==='s1').g,T1)===840);
 await A.evaluate(()=>{S.active='t1';SEL=null;saveLocal();render()});
 chk('Beim Öffnen der Reise: Kocher wieder 420 g',await A.evaluate(T1=>eval(T1).pack['*'].items.find(x=>x.id==='s1').g,T1)===420);
 chk('Beim Öffnen der Reise: Stand s (Gewicht der Liste) aktuell',await A.evaluate(T1=>eval(T1).pack['anna@x.de'].s.w===pSumOf(eval(T1)).w,T1));

 /* 6: Neu eingebrachte Sachen tragen src; nichts ändert sich ohne Vorlagenänderung (kein Dauerhochladen) */
 await A.evaluate(T1=>{const t=eval(T1);pShared(t,s=>{s.items.push({id:'s9',t:'Kocher',g:1})})},T1);await A.evaluate(()=>render());
 const n0=trips.t1.version;await settle(A);await A.evaluate(()=>{render();render()});await A.waitForTimeout(0);
 chk('Ohne Änderung kein weiteres Hochladen',await A.evaluate(T1=>cloudClean(eval(T1)),T1));
 await A.evaluate(T1=>{const t=eval(T1);pShared(t,s=>{s.tents=[]});const el={value:'Hubba',dataset:{pktent:'z1'}};packSel(t,el)},T1);
 chk('Neu gewähltes Zelt trägt src',await A.evaluate(T1=>eval(T1).pack['*'].tents[0].src,T1)==='anna@x.de');
 chk('Bereinigung behält src und verwirft Unsinn',await A.evaluate(()=>{const r=fixTP({'*':{items:[{id:'a',t:'X',src:'  Anna@X.de '}],tents:[{id:'z1',t:'T',src:'B@x.de',p:[]}]}});return r['*'].items[0].src==='anna@x.de'&&r['*'].tents[0].src==='b@x.de'}));
 }catch(e){console.log('❌ Abbruch',e.message);fail++}
 console.log(pass+' bestanden, '+fail+' fehlgeschlagen');await b.close();srv.close()});
