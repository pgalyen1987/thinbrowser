import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
// pick the top-level category option inside the open dropdown
const opt = page.locator('li', { hasText: /^Programming & Tech$/ }).first();
await opt.click({timeout:8000}).catch(async e=>{
  console.log("direct click failed:",e.message.slice(0,60));
  await page.getByText("Programming & Tech", {exact:true}).first().click({timeout:8000});
});
await page.waitForTimeout(2500);
const subs = await page.evaluate(()=>{
  const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return Array.from(document.querySelectorAll('li,[role="option"]')).filter(vis)
    .map(e=>(e.innerText||"").trim()).filter(t=>t&&t.length<50&&!/^\d\n/.test(t)).slice(0,45);
});
console.log("subcategories:",JSON.stringify(subs,null,1));
await page.screenshot({path:"/home/me/agent-browser/fv-cat2.png"});
await b.close();
