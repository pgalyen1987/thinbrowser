import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const h = await page.evaluateHandle(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div')).filter(v)
    .filter(e=>/^WEBSITE DEVELOPMENT$/i.test((e.innerText||"").trim()));
  // the OUTER 250px-wide div is the control
  const outer=els.find(e=>Math.round(e.getBoundingClientRect().width)===250);
  if(outer) outer.scrollIntoView({block:"center"});
  return outer||null;
});
const el=h.asElement();
if(!el){console.log("control not found");process.exit(1);}
await page.waitForTimeout(800);
await el.click();
await page.waitForTimeout(2500);
await page.screenshot({path:"/home/me/agent-browser/fv-cat6.png"});
const opts = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return [...new Set(Array.from(document.querySelectorAll('div,span,li')).filter(v)
    .map(e=>(e.innerText||"").trim())
    .filter(t=>/^[A-Z &/,'-]{4,45}$/.test(t)))].slice(0,30);
});
console.log("options:",JSON.stringify(opts,null,1).slice(0,1400));
await b.close();
