import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.mouse.click(552+125, 650+19);   // centre of the subcategory dropdown
await page.waitForTimeout(2500);
await page.screenshot({path:"/home/me/agent-browser/fv-cat5.png"});
const opts = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return Array.from(document.querySelectorAll('div,span,li')).filter(v)
    .map(e=>(e.innerText||"").trim())
    .filter(t=>/^[A-Z &/-]{4,40}$/.test(t))
    .slice(0,25);
});
console.log("visible caps-text:",JSON.stringify([...new Set(opts)],null,1).slice(0,1200));
await b.close();
