import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
// 1. PHP radio
const php = await page.evaluate(()=>{
  const rows=Array.from(document.querySelectorAll('label,div')).filter(e=>(e.innerText||"").trim()==="PHP");
  for(const r of rows){const rb=r.querySelector('input[type=radio],input[type=checkbox]')||r.parentElement?.querySelector('input[type=radio],input[type=checkbox]');
    if(rb){ if(!rb.checked) rb.click(); return rb.checked; }}
  return "not found";
});
console.log("PHP selected:",php);
await page.waitForTimeout(1500);
// 2. service type dropdown by coordinates
await page.mouse.click(504,437);
await page.waitForTimeout(3000);
await page.screenshot({path:"/home/me/agent-browser/fv-sd8.png"});
await b.close();
