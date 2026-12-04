import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9335",{timeout:60000});
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("manage_gigs"))||pages[0];
await page.waitForTimeout(2000);
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
const i=t.indexOf("Category");
console.log(t.slice(i,i+420));
const sizes = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return Array.from(document.querySelectorAll('div,span,button')).filter(v)
    .filter(e=>/^SELECT A SERVICE TYPE$/i.test((e.innerText||"").trim()))
    .map(e=>{const r=e.getBoundingClientRect();return{tag:e.tagName,w:Math.round(r.width)};});
});
console.log("service-type controls:",JSON.stringify(sizes));
await page.screenshot({path:"/home/me/agent-browser/fv-now.png"});
await b.close();
