import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const ta = page.locator('textarea[placeholder*="really good at"]').first();
await ta.click();
await ta.fill("build or fix a custom WooCommerce plugin");
await page.waitForTimeout(3500);
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
console.log("title now:", await ta.inputValue());
// after a title, Fiverr suggests category - dump the combobox-ish controls
const ui = await page.evaluate(()=>{
  const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return Array.from(document.querySelectorAll('[role="combobox"],[role="listbox"],select,[class*="select"],[class*="dropdown"]'))
    .filter(vis).map(e=>({role:e.getAttribute("role")||e.tagName,txt:(e.innerText||"").trim().slice(0,70)})).slice(0,12);
});
console.log("selectors:",JSON.stringify(ui,null,1));
console.log("page snippet:", t.slice(250,900));
await page.screenshot({path:"/home/me/agent-browser/fv-step1.png"});
await b.close();
