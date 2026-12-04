import { chromium } from 'playwright';
const b = await chromium.launch({ headless:true, args:['--no-sandbox'] });
const ctx = await b.newContext({ viewport:{width:1024,height:1024}, deviceScaleFactor:1 });
const p = await ctx.newPage();
await p.goto('file:///home/me/boss/work/phuzzles-mkt/ad/dish.svg', { waitUntil:'load' });
await p.waitForTimeout(600);
await p.screenshot({ path:'/home/me/boss/work/phuzzles-mkt/ad/dish.png' });
await b.close(); console.log('dish.png rendered');
