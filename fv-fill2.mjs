import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const prices=[80,150,300];
const loc = page.locator('input[type=number][min="80"]');
const n = await loc.count();
console.log("price inputs found:", n);
for(let i=0;i<Math.min(3,n);i++){
  const el = loc.nth(i);
  await el.click();
  await el.fill(String(prices[i]));
  await page.waitForTimeout(500);
}
await page.waitForTimeout(1500);
const vals = await page.evaluate(()=>Array.from(document.querySelectorAll('input[type=number][min="80"]')).map(e=>e.value));
console.log("prices now:", JSON.stringify(vals));
await page.screenshot({path:"/home/me/agent-browser/fv-priced.png"});
await b.close();
