import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const h=await page.evaluateHandle(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div')).filter(v)
    .filter(e=>/^SELECT A SERVICE TYPE$/i.test((e.innerText||"").trim()));
  const outer=els.find(e=>Math.round(e.getBoundingClientRect().width)>=200)||els[0];
  if(outer) outer.scrollIntoView({block:"center"});
  return outer||null;
});
const el=h.asElement();
if(el){ await page.waitForTimeout(1200); await el.click(); }
await page.waitForTimeout(3000);
const opts = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return [...new Set(Array.from(document.querySelectorAll('li,div,span')).filter(v)
    .map(e=>(e.innerText||"").trim()).filter(t=>t.length>2&&t.length<42&&/^[A-Z]/.test(t)))].slice(0,40);
});
console.log(JSON.stringify(opts,null,1).slice(0,1600));
await page.screenshot({path:"/home/me/agent-browser/fv-sd7.png"});
await b.close();
