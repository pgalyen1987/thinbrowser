import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.goto("https://www.fiverr.com/users/rebel_studios_/manage_gigs/build-or-fix-a-custom-woocommerce-plugin/edit?wizard=0&tab=general",{waitUntil:"domcontentloaded",timeout:45000});
await page.waitForTimeout(5000);
const info = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const cands=Array.from(document.querySelectorAll('div,span,button')).filter(v)
    .filter(e=>/^WEBSITE DEVELOPMENT$/i.test((e.innerText||"").trim()))
    .map(e=>{const r=e.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),x:Math.round(r.x),y:Math.round(r.y),tag:e.tagName};});
  return cands;
});
console.log("candidates:",JSON.stringify(info));
await b.close();
