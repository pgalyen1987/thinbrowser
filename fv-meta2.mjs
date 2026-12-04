import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const tabs = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return [...new Set(Array.from(document.querySelectorAll('div,span')).filter(v)
    .map(e=>(e.innerText||"").trim())
    .filter(t=>/^(PROGRAMMING LANGUAGE|PLATFORM|EXPERTISE|FRONTEND FRAMEWORK|BACKEND FRAMEWORK)\s*\*?$/.test(t)))];
});
console.log("tabs:",JSON.stringify(tabs));
// open PLATFORM
const ok = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div,span')).filter(v)
    .filter(e=>/^PLATFORM\s*\*?$/.test((e.innerText||"").trim()));
  if(!els.length) return false;
  els[els.length-1].click(); return true;
});
console.log("opened PLATFORM:",ok);
await page.waitForTimeout(2500);
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
const i=t.indexOf("Select the");
console.log(t.slice(i,i+400));
await page.screenshot({path:"/home/me/agent-browser/fv-plat.png"});
await b.close();
