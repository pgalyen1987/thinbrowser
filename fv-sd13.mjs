import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const ok = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div,li,span')).filter(v)
    .filter(e=>(e.innerText||"").trim()==="PLUGINS DEVELOPMENT");
  if(!els.length) return false;
  els[els.length-1].click(); return true;
});
console.log("selected PLUGINS DEVELOPMENT:",ok);
await page.waitForTimeout(4000);
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
const i=t.indexOf("Service type");
console.log(t.slice(i,i+380));
await page.screenshot({path:"/home/me/agent-browser/fv-sd13.png"});
await b.close();
