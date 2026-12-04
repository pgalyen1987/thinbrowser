import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages = [];
for (const c of b.contexts()) for (const p of c.pages()) pages.push(p);
const page = pages.find(p => p.url().includes("fiverr.com"));
await page.goto("https://www.fiverr.com/manage_gigs/new", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);
console.log("url:", page.url());
const t = (await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
console.log("blocked:", /human touch|PRESS & HOLD|PXCR/i.test(t));
console.log("text:", t.slice(0,700));
const fields = await page.evaluate(() => {
  const out=[];
  document.querySelectorAll("input,textarea,select,button[type=submit]").forEach(e=>{
    const r=e.getBoundingClientRect(); if(r.width===0&&r.height===0) return;
    out.push({tag:e.tagName.toLowerCase(),type:e.type||"",name:e.name||"",id:e.id||"",
      ph:e.placeholder||"",aria:e.getAttribute("aria-label")||"",txt:(e.innerText||"").slice(0,30)});
  });
  return out.slice(0,25);
});
console.log("fields:", JSON.stringify(fields,null,1));
await page.screenshot({ path: "/home/me/agent-browser/fv-new.png", fullPage:false });
await b.close();
