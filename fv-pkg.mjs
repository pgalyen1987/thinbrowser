import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.evaluate(()=>{
  const el=Array.from(document.querySelectorAll('*')).find(e=>(e.innerText||"").trim().startsWith("Packages"));
  if(el) el.scrollIntoView({block:"start"});
});
await page.waitForTimeout(1500);
await page.screenshot({path:"/home/me/agent-browser/fv-pkg.png"});
const f = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return {
    textareas: Array.from(document.querySelectorAll('textarea')).filter(v).map(e=>({ph:e.placeholder||"",val:(e.value||"").slice(0,30),top:Math.round(e.getBoundingClientRect().top)})),
    textinputs: Array.from(document.querySelectorAll('input[type=text]')).filter(v).map(e=>({ph:e.placeholder||"",val:(e.value||"").slice(0,30),top:Math.round(e.getBoundingClientRect().top)})).slice(0,8)
  };
});
console.log(JSON.stringify(f,null,1).slice(0,1500));
await b.close();
