import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.waitForTimeout(2000);
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
const i=t.indexOf("Service type");
console.log("after-category:", t.slice(i, i+450));
const caps = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return [...new Set(Array.from(document.querySelectorAll('div,span')).filter(v)
    .map(e=>(e.innerText||"").trim()).filter(t=>/^[A-Z &/,'-]{3,40}$/.test(t)))].slice(0,20);
});
console.log("controls:",JSON.stringify(caps));
await page.screenshot({path:"/home/me/agent-browser/fv-sd6.png"});
await b.close();
