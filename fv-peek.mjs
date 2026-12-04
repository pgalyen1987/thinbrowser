import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
console.log("url:",page.url());
console.log("blocked:", /human touch|PRESS & HOLD|PXCR/i.test(t));
console.log("sample:", t.slice(0,260));
await b.close();
