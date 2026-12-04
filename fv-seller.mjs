import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
for (const u of ["https://www.fiverr.com/seller_dashboard","https://www.fiverr.com/manage_gigs"]) {
  try {
    await page.goto(u,{waitUntil:"domcontentloaded",timeout:45000});
    await page.waitForTimeout(5000);
    const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
    console.log("\n=== requested:",u);
    console.log("landed:",page.url());
    console.log("blocked:",/human touch|PRESS & HOLD|PXCR/i.test(t));
    console.log("text:",t.slice(0,450));
  } catch(e){ console.log(u,"ERR",e.message.slice(0,100)); }
}
await page.screenshot({path:"/home/me/agent-browser/fv-seller.png"});
await b.close();
