import { chromium } from 'playwright';
const [svg,out] = process.argv.slice(2);
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:880,height:880},deviceScaleFactor:1});
const p=await ctx.newPage();
await p.goto('file://'+svg,{waitUntil:'load'}); await p.waitForTimeout(500);
await p.screenshot({path:out}); await b.close(); console.log('rendered',out);
