import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.goto("https://www.fiverr.com/seller_dashboard",{waitUntil:"domcontentloaded",timeout:45000});
await page.waitForTimeout(4000);
const links = await page.evaluate(()=>Array.from(document.querySelectorAll("a")).map(a=>({t:(a.innerText||"").trim().slice(0,40),h:a.getAttribute("href")||""})).filter(x=>/gig/i.test(x.t+x.h)).slice(0,20));
console.log("gig links on dashboard:", JSON.stringify(links,null,1));
await b.close();
