import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.waitForTimeout(1500);
const f = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const out=[];
  document.querySelectorAll('input,textarea,select').forEach(e=>{
    if(!v(e))return;
    out.push({tag:e.tagName.toLowerCase(),type:e.type||"",name:e.name||"",ph:e.placeholder||"",
      aria:e.getAttribute("aria-label")||"", val:(e.value||"").slice(0,30),
      opts:e.tagName==="SELECT"?Array.from(e.options).slice(0,10).map(o=>o.text.trim()):undefined});
  });
  return out.slice(0,30);
});
console.log(JSON.stringify(f,null,1).slice(0,2600));
await page.screenshot({path:"/home/me/agent-browser/fv-price.png"});
await b.close();
