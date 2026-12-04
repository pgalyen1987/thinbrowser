import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const h = await page.evaluateHandle(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div,span,button')).filter(v)
    .filter(e=>/select a service type/i.test((e.innerText||"").trim()) && (e.innerText||"").trim().length<40);
  return els[els.length-1] || null;
});
const el = h.asElement();
if(!el){ console.log("not found"); process.exit(1); }
await el.click();
await page.waitForTimeout(2500);
const opts = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return Array.from(document.querySelectorAll('li,[role="option"]')).filter(v)
    .map(e=>(e.innerText||"").trim())
    .filter(t=>t&&t.length<45&&!/Overview|Pricing|Gallery|Publish|Requirements|Keyword|Repeat|Fiverr|Become|Forum|Events|Community|Service Catalog|How Fiverr/i.test(t)).slice(0,30);
});
console.log("service types:",JSON.stringify(opts,null,1));
await page.screenshot({path:"/home/me/agent-browser/fv-svc.png"});
await b.close();
