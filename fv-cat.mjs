import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
// the category control sits under the "Category" label
const cat = page.locator('text=SELECT A CATEGORY').first();
const n = await cat.count().catch(()=>0);
console.log("SELECT A CATEGORY count:", n);
const target = n ? cat : page.locator('text=SELECT A SUBCATEGORY').first();
await target.click({timeout:10000}).catch(e=>console.log("click err",e.message.slice(0,80)));
await page.waitForTimeout(2500);
const opts = await page.evaluate(()=>{
  const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return Array.from(document.querySelectorAll('li,[role="option"]')).filter(vis)
    .map(e=>(e.innerText||"").trim()).filter(t=>t&&t.length<60).slice(0,40);
});
console.log("options:",JSON.stringify(opts,null,1));
await page.screenshot({path:"/home/me/agent-browser/fv-cat.png"});
await b.close();
