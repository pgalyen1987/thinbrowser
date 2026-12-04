import { chromium } from 'playwright';
const D='/home/me/boss/work/phuzzles-mkt/ad/badges';
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:600,height:220},deviceScaleFactor:3});
const p=await ctx.newPage();
await p.goto(`file://${D}/app-store.svg`,{waitUntil:'load'});
await p.waitForTimeout(250);
await p.screenshot({path:`${D}/app-store.png`, omitBackground:true, clip:{x:0,y:0,width:180,height:60}});
await b.close(); console.log('app-store.png');
