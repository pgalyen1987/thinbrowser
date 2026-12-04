import { chromium } from 'playwright';
const D='/home/me/boss/work/phuzzles-mkt/ad/dogs';
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:320,height:320},deviceScaleFactor:2});
const p=await ctx.newPage();
for(const n of ['dog-a','dog-b','dog-b-shock']){
  await p.goto(`file://${D}/${n}.svg`,{waitUntil:'load'});
  await p.waitForTimeout(250);
  await p.screenshot({path:`${D}/${n}.png`, omitBackground:true});
}
await b.close(); console.log('dogs rendered');
