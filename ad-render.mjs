import { chromium } from 'playwright';
import fs from 'node:fs';
const DIR='/home/me/boss/work/phuzzles-mkt/ad';
const only = process.argv[2] && process.argv[2] !== '-' ? process.argv[2].split(',').map(Number) : null;
const outdir = process.argv[3] || `${DIR}/frames`;
const cfgPath = process.argv[4] || null;   // JSON of copy + art overrides, injected as window.AD_CFG
fs.mkdirSync(outdir,{recursive:true});
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1080,height:1920},deviceScaleFactor:1});
const p=await ctx.newPage();
if (cfgPath) {
  const cfg = JSON.parse(fs.readFileSync(cfgPath,'utf8'));
  await p.addInitScript(c => { window.AD_CFG = c; }, cfg);
  console.log('config:', cfgPath);
}
await p.goto('file://'+DIR+'/ad.html',{waitUntil:'load'});
await p.evaluate(()=>document.fonts.ready);
await p.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0));
await p.waitForTimeout(400);
const {dur,fps}=await p.evaluate(()=>({dur:window.AD_DUR,fps:window.AD_FPS}));
const total=Math.round(dur*fps);
const list = only ?? Array.from({length:total},(_,i)=>i);
let n=0;
for(const f of list){
  await p.evaluate(f=>window.setFrame(f), f);
  await p.screenshot({path:`${outdir}/${String(f).padStart(5,'0')}.png`});
  if(++n%60===0) console.log('  frame',f,'/',total);
}
console.log('rendered',n,'frames of',total,'to',outdir);
await b.close();
