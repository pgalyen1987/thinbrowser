import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
for(const want of ["WooCommerce","WordPress"]){
  const r = await page.evaluate((w)=>{
    const rows=Array.from(document.querySelectorAll('label,div')).filter(e=>(e.innerText||"").trim()===w);
    for(const row of rows){
      const cb=row.querySelector('input[type=checkbox]')||row.parentElement?.querySelector('input[type=checkbox]');
      if(cb){ if(!cb.checked) cb.click(); return true; }
    }
    return false;
  }, want);
  console.log(want, r?"clicked":"NOT FOUND");
  await page.waitForTimeout(700);
}
await page.waitForTimeout(1200);
const state = await page.evaluate(()=>{
  const out={};
  document.querySelectorAll('input[type=checkbox]').forEach(cb=>{
    const l=(cb.closest('label')?.innerText||cb.parentElement?.innerText||"").trim().slice(0,20);
    if(/WooCommerce|WordPress|Shopify/i.test(l)) out[l]=cb.checked;
  });
  return out;
});
console.log("verified:",JSON.stringify(state));
await b.close();
