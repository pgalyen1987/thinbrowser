import { chromium } from 'playwright';
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:1100,height:1500},deviceScaleFactor:1});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:8912/daily/',{waitUntil:'load',timeout:60000});
await p.evaluate(()=>document.fonts.ready);
await p.waitForTimeout(6000);
const m=await p.evaluate(()=>({cards:document.querySelectorAll('.card').length,
  tiles:document.querySelectorAll('.grid i').length,
  font:getComputedStyle(document.querySelector('h1')).fontFamily,
  imagesLoaded:[...document.querySelectorAll('.grid i')].filter(e=>getComputedStyle(e).backgroundImage!=='none').length}));
console.log(JSON.stringify(m));
await p.screenshot({path:'/tmp/claude-1000/-home-me/8320ef49-3c24-4b11-a089-67586866f146/scratchpad/daily.png'});
await b.close();
