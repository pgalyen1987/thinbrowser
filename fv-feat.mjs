import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const want=["Payment","Shipping","Inventory","Form","Analytics"];
for(const w of want){
  const ok = await page.evaluate((w)=>{
    const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
    // find a label/row whose text is exactly w and has a checkbox
    const rows=Array.from(document.querySelectorAll('label,div')).filter(v)
      .filter(e=>(e.innerText||"").trim()===w);
    for(const r of rows){
      const cb=r.querySelector('input[type=checkbox]')||r.parentElement?.querySelector('input[type=checkbox]');
      if(cb){ if(!cb.checked) cb.click(); return true; }
    }
    return false;
  }, w);
  console.log(w, ok?"clicked":"NOT FOUND");
  await page.waitForTimeout(600);
}
// VERIFY by reading .checked, not by trusting the click
const state = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const out={};
  document.querySelectorAll('input[type=checkbox]').forEach(cb=>{
    if(!v(cb)&&!v(cb.parentElement))return;
    const lbl=(cb.closest('label')?.innerText||cb.parentElement?.innerText||"").trim().slice(0,22);
    if(lbl) out[lbl]=cb.checked;
  });
  return out;
});
console.log("checkbox state:",JSON.stringify(state));
await b.close();
