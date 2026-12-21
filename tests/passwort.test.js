/* Radpack-Test: passwort – Passwort-Regeln wie in Supabase (8.21). Aufruf: node tests/passwort.test.js (Playwright + Chromium nötig)
   Hinweis unter dem Feld, Prüfung vor dem Absenden mit Liste des Fehlenden, verständliche Meldung bei Ablehnung durch Supabase,
   Hinweis nach der Anmeldung mit einem Passwort, das die neuen Regeln nicht erfüllt. */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=process.env.ROOT||path.resolve(__dirname,'..'),FAKE=fs.readFileSync(path.join(__dirname,'lib','fake-sb.js'),'utf8');
let signups=0;
const auth=s=>{const q=JSON.parse(s);if(q.op==='signup'){signups++;return '{}'}return JSON.stringify({user:{id:'u1',email:q.email}})};
const db=()=>JSON.stringify({data:[],error:null});
const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.end(d)})}).listen(8795,async()=>{
 const b=await chromium.launch();let ok=0,bad=0;const chk=(n,c,x)=>{if(c){ok++;console.log('✅',n)}else{bad++;console.log('❌',n,x===undefined?'':JSON.stringify(x))}};const errs=[];
 try{
 const pg=await (await b.newContext({viewport:{width:390,height:844}})).newPage();pg.on('pageerror',e=>errs.push(e.message));
 await pg.exposeFunction('__sb',db);await pg.exposeFunction('__auth',auth);
 await pg.route('**/supabase.js',rt=>rt.fulfill({contentType:'application/javascript',body:FAKE}));await pg.route(/nominatim|komoot|amazonaws/,rt=>rt.abort());
 await pg.goto('http://localhost:8795/');await pg.waitForSelector('#lpage #aEmail');
 chk('Anmelden: Passwortfeld ohne Mindestlänge (ältere Passwörter gehen weiter)',await pg.$eval('#aPw',i=>!i.hasAttribute('minlength')&&!i.hasAttribute('passwordrules')));
 chk('Anmelden: kein Regel-Hinweis',!(await pg.$('#aBody .pwhint')));

 // Konto anlegen
 await pg.click('#lpage [data-mode=signup]');await pg.waitForSelector('#aPw2');
 const hint=await pg.textContent('#aBody .pwhint');
 chk('Konto anlegen: Hinweis nennt die Regeln',/10 Zeichen/.test(hint)&&/Klein- und Großbuchstaben/.test(hint)&&/Ziffer/.test(hint)&&/Sonderzeichen/.test(hint),hint);
 chk('Konto anlegen: Feld mit minlength 10 und passwordrules (Passwort-Vorschlag am iPhone)',await pg.$eval('#aPw',i=>i.getAttribute('minlength')==='10'&&/required: upper/.test(i.getAttribute('passwordrules'))));
 const tryPw=async(a,b2)=>{/* authRender setzt nach 30 ms den Fokus auf ein Feld; erst danach füllen, sonst landet der Text unter Last im falschen Feld (war wackelig: „stimmen nicht überein“) */await pg.waitForFunction(()=>{const a=document.activeElement;return a&&a.tagName==='INPUT'&&a.closest('#aBody')});await pg.fill('#aEmail','neu@x.de');await pg.fill('#aPw',a);await pg.fill('#aPw2',b2??a);await pg.evaluate(()=>document.querySelectorAll('#aBody .aerr').forEach(x=>x.remove()))/* alte Meldung weg, sonst liest der Test sie (war wackelig) */;await pg.click('#aBody .btn.primary');
  await pg.waitForFunction(()=>document.querySelector('#aBody .aerr')||document.querySelector('[data-act=a-resend]'));return (await pg.$('#aBody .aerr'))?await pg.textContent('#aBody .aerr'):'OK'};
 let e=await tryPw('geheim123');
 chk('Zu schwach: Meldung nennt, was fehlt',/fehlt noch/.test(e)&&/10 Zeichen/.test(e)&&/Großbuchstabe/.test(e)&&/Sonderzeichen/.test(e)&&!/Kleinbuchstabe/.test(e)&&!/Ziffer/.test(e),e);
 chk('Zu schwach: nichts an Supabase geschickt',signups===0,signups);
 e=await tryPw('Geheimnis12');chk('Nur Sonderzeichen fehlt',/fehlt noch: ein Sonderzeichen/.test(e)&&!/Zeichen,/.test(e),e);
 e=await tryPw('Geheim12€x');chk('€ zählt nicht als Sonderzeichen (wie bei Supabase)',/Sonderzeichen/.test(e),e);
 e=await tryPw('Geheim123!','Geheim123?');chk('Wiederholung abweichend: eigene Meldung',/stimmen nicht überein/.test(e),e);
 e=await tryPw('Geheim123!');chk('Gültiges Passwort: Konto angelegt, Mail-Hinweis',e==='OK'&&signups===1,{e,signups});

 // Ablehnung durch Supabase (z. B. andere Regeln im Dashboard)
 await pg.click('#aBody [data-mode=login]').catch(()=>{});await pg.evaluate(()=>authRender('signup'));await pg.waitForSelector('#aPw2');
 await pg.evaluate(()=>{window.__su=sb.auth.signUp;sb.auth.signUp=async()=>({data:{},error:{code:'weak_password',reasons:['characters'],message:'Password should contain at least one character of each'}})});
 e=await tryPw('Geheim123!');chk('Supabase lehnt ab: deutsche Meldung mit Regeln',/zu schwach/.test(e)&&/10 Zeichen/.test(e)&&!/Password should/.test(e),e);
 await pg.evaluate(()=>{sb.auth.signUp=async()=>({data:{},error:{code:'weak_password',reasons:['pwned'],message:'pwned'}})});
 e=await tryPw('Geheim123!');chk('Supabase: Passwort aus Datenleck → eigene Meldung',/Datenlecks/.test(e),e);
 await pg.evaluate(()=>{sb.auth.signUp=window.__su});

 // Neues Passwort (Link aus der Mail)
 await pg.evaluate(()=>__fakeRecovery('neu@x.de'));await pg.waitForSelector('#mAuth:not([hidden]) #aPw2');
 chk('Neues Passwort: Hinweis mit Regeln',/10 Zeichen/.test(await pg.textContent('#mAuth .pwhint')));
 await pg.fill('#aPw','kurz1!');await pg.fill('#aPw2','kurz1!');await pg.click('#aBody .btn.primary');await pg.waitForSelector('#aBody .aerr');
 e=await pg.textContent('#aBody .aerr');chk('Neues Passwort zu schwach: Meldung nennt, was fehlt',/10 Zeichen/.test(e)&&/Großbuchstabe/.test(e),e);

 // Anmeldung mit altem, schwachem Passwort: geht, aber mit Hinweis
 await pg.evaluate(()=>{closeM('mAuth');sb.auth.signInWithPassword=async()=>({data:{session:{},weakPassword:{reasons:['length']}},error:null});authRender('login');openM('mAuth')});
 await pg.waitForSelector('#mAuth:not([hidden]) #aPw');await pg.fill('#aEmail','neu@x.de');await pg.fill('#aPw','alt12345');await pg.click('#aBody .btn.primary');
 await pg.waitForFunction(()=>/Regeln nicht mehr/.test(document.getElementById('toast').textContent));
 chk('Altes schwaches Passwort: angemeldet, Hinweis auf „Passwort vergessen“',/Passwort vergessen/.test(await pg.textContent('#toast')));
 chk('Keine Seitenfehler',!errs.length,errs);
 }catch(x){bad++;console.log('❌ Abbruch:',x.message.split('\n')[0])}
 console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);await b.close();srv.close();process.exit(bad?1:0)});
