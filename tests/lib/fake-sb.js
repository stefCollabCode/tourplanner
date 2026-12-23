/* Nachgebauter Supabase-Client für Tests: Daten im Testprozess (window.__sb), Regeln wie in supabase/schema.sql */
(function(){const KEY='fake-sb-session';const L=[];let ses=JSON.parse(localStorage.getItem(KEY)||'null');
 const fire=(ev)=>L.forEach(f=>f(ev,ses));const setS=s=>{ses=s;if(s)localStorage.setItem(KEY,JSON.stringify(s));else localStorage.removeItem(KEY)};
 function B(table){const q={table,op:'select',filters:[],single:false,payload:null};const b={
  select(c){if(q.op==='select')q.op='select';q.cols=c;return b},insert(p){q.op='insert';q.payload=p;return b},update(p){q.op='update';q.payload=p;return b},delete(){q.op='delete';return b},upsert(p){q.op='upsert';q.payload=p;return b},
  eq(k,v){q.filters.push([k,v]);return b},order(){return b},single(){q.single=true;return b},
  then(res,rej){return window.__sb(JSON.stringify(Object.assign({},q,{user:ses&&ses.user}))).then(r=>JSON.parse(r)).then(res,rej)}};return b}
 window.__fakeRecovery=async email=>{const r=JSON.parse(await window.__auth(JSON.stringify({op:'session',email})));setS({user:r.user});fire('PASSWORD_RECOVERY')};
 /* Speicher (Storage): Daten im Testprozess über window.__stor; ohne __stor fehlt der Bucket */
 const b64=bl=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(String(f.result).split(',')[1]||'');f.readAsDataURL(bl)});
 const noB={data:null,error:{message:'Bucket not found',statusCode:'404'}},S=b=>({
  async upload(p,bl,o){if(!window.__stor)return noB;return JSON.parse(await window.__stor(JSON.stringify({op:'upload',b,p,d:await b64(bl),ct:(o&&o.contentType)||bl.type,upsert:!!(o&&o.upsert),user:ses&&ses.user})))},
  async download(p){if(!window.__stor)return noB;const r=JSON.parse(await window.__stor(JSON.stringify({op:'download',b,p,user:ses&&ses.user})));if(r.error)return r;
   const x=atob(r.data.d),u=new Uint8Array(x.length);for(let i=0;i<x.length;i++)u[i]=x.charCodeAt(i);return {data:new Blob([u],{type:r.data.ct}),error:null}},
  async remove(ps){if(!window.__stor)return noB;return JSON.parse(await window.__stor(JSON.stringify({op:'remove',b,ps,user:ses&&ses.user})))}});
 window.supabase={createClient(){return {from:B,storage:{from:S},rpc(fn,args){return window.__sb(JSON.stringify({table:'rpc',op:'rpc',fn,args,user:ses&&ses.user})).then(r=>JSON.parse(r))},auth:{
  onAuthStateChange(f){L.push(f);setTimeout(()=>f('INITIAL_SESSION',ses),0);return {data:{subscription:{unsubscribe(){}}}}},
  async signInWithPassword({email,password}){const r=JSON.parse(await window.__auth(JSON.stringify({op:'login',email,password})));if(r.error)return {data:{},error:r.error};setS({user:r.user});fire('SIGNED_IN');return {data:{session:ses},error:null}},
  async signUp({email,password}){await window.__auth(JSON.stringify({op:'signup',email,password}));return {data:{user:{email},session:null},error:null}},
  async verifyOtp({email,token,type}){const r=JSON.parse(await window.__auth(JSON.stringify({op:'verify',email,token,type})));if(r.error)return {data:{},error:r.error};setS({user:r.user});fire('SIGNED_IN');return {data:{session:ses},error:null}},
  async resend(){return {error:null}},async resetPasswordForEmail(){return {error:null}},
  async updateUser({password}){await window.__auth(JSON.stringify({op:'setpw',email:ses.user.email,password}));fire('USER_UPDATED');return {data:{},error:null}},
  async signOut(){setS(null);fire('SIGNED_OUT');return {error:null}}}}}}})();
