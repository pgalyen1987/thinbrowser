import { chromium } from 'playwright';
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:500,height:1000},deviceScaleFactor:2});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:8912/',{waitUntil:'load',timeout:60000});
await p.waitForTimeout(3500);
await p.locator('#board .tile').first().waitFor({timeout:20000});
const readOrder=()=>p.evaluate(()=>{const ts=[...document.querySelectorAll('#board .tile')];const n=Math.round(Math.sqrt(ts.length));
 const raw=ts.map(t=>{const bp=getComputedStyle(t).backgroundPosition.split(' ');return{x:parseFloat(bp[0]),y:parseFloat(bp[1])};});
 const xs=[...new Set(raw.map(r=>r.x))].sort((a,c)=>a-c),ys=[...new Set(raw.map(r=>r.y))].sort((a,c)=>a-c);
 return{order:raw.map(r=>ys.indexOf(r.y)*n+xs.indexOf(r.x))};});
let {order}=await readOrder(); const tiles=p.locator('#board .tile');
for(let c=0;c<order.length;c++){ if(order[c]===c) continue; const s=order.indexOf(c);
 await tiles.nth(c).click({force:true}); await p.waitForTimeout(120);
 await tiles.nth(s).click({force:true}); await p.waitForTimeout(200);
 [order[c],order[s]]=[order[s],order[c]]; }
await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(()=>({
  hasMore: !!document.getElementById('more-puzzles'),
  text: document.getElementById('more-puzzles')?.textContent,
  href: document.getElementById('more-puzzles')?.getAttribute('href'),
}))));
await b.close();
