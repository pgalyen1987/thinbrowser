import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const descs=[
 "One bug fix in an existing WooCommerce plugin. Reproduced on a copy first. Source included.",
 "A custom plugin: one feature with its own settings page. Tested on a real WooCommerce install.",
 "Multi-feature plugin with an admin UI, built to your spec. Tested on a real install, documented."
];
descs.forEach((d,i)=>console.log(i,d.length,"chars"));
const descLoc = page.locator('textarea[placeholder="Describe the details of your offering"]');
for(let i=0;i<3;i++){ await descLoc.nth(i).click(); await descLoc.nth(i).fill(descs[i]); await page.waitForTimeout(400); }
await page.waitForTimeout(1200);
const got = await page.evaluate(()=>Array.from(document.querySelectorAll('textarea[placeholder="Describe the details of your offering"]')).map(e=>e.value));
got.forEach((g,i)=>console.log("stored",i,JSON.stringify(g)));
await b.close();
