// Erzeugt die iOS-Startbilder in start/ (8.38). Aufruf: node tests/startbilder.js – danach die ausgegebenen <link>-Zeilen mit index.html vergleichen.
const {chromium}=require('playwright');const fs=require('fs');const root=require('path').join(__dirname,'..');
const icon='data:image/png;base64,'+fs.readFileSync(root+'/icon-512.png').toString('base64');
// iPhones hochkant: CSS-Breite, -Höhe, Pixeldichte
const D=[[320,568,2],[375,667,2],[414,736,3],[375,812,3],[414,896,2],[414,896,3],[390,844,3],[428,926,3],[393,852,3],[430,932,3],[402,874,3],[440,956,3],[420,912,3]];
(async()=>{const b=await chromium.launch();const links=[];
for(const [w,h,r] of D)for(const dark of [0,1]){const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:r});const p=await c.newPage();
 await p.setContent(`<html><body style="margin:0;background:${dark?'#121714':'#f3efe6'}"><img src="${icon}" style="position:absolute;left:50%;top:50%;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:22px;box-shadow:0 10px 28px -10px rgba(0,0,0,.4)"></body></html>`);
 const f=`start/${w*r}x${h*r}${dark?'-dunkel':''}.png`;await p.screenshot({path:root+'/'+f});await c.close();
 links.push(`<link rel="apple-touch-startup-image" href="${f}" media="(device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:${r}) and (orientation:portrait) and (prefers-color-scheme:${dark?'dark':'light'})">`)}
console.log(links.join('\n'));await b.close()})();
