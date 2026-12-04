import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.evaluate(()=>{
  const rows=Array.from(document.querySelectorAll('label,div')).filter(e=>(e.innerText||"").trim()==="Membership");
  for(const r of rows){const cb=r.querySelector('input[type=checkbox]')||r.parentElement?.querySelector('input[type=checkbox]');
    if(cb&&!cb.checked){cb.click();return;}}
});
await page.waitForTimeout(1200);
const n = await page.evaluate(()=>Array.from(document.querySelectorAll('input[type=checkbox]')).filter(c=>c.checked).length);
console.log("checked count:",n);
// open PLUGINS tab
const h=await page.evaluateHandle(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div,span,button,label')).filter(v)
    .filter(e=>/^PLUGINS\s*\*?$/i.test((e.innerText||"").trim()));
  return els[els.length-1]||null;
});
const el=h.asElement(); if(el){await el.click(); console.log("opened PLUGINS");}
await page.waitForTimeout(2000);
await page.screenshot({path:"/home/me/agent-browser/fv-plug.png"});
await b.close();
