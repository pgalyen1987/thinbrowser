import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const sizes = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return Array.from(document.querySelectorAll('div,span,button')).filter(v)
    .filter(e=>/^SELECT A SERVICE TYPE$/i.test((e.innerText||"").trim()))
    .map(e=>{const r=e.getBoundingClientRect();return{tag:e.tagName,w:Math.round(r.width),h:Math.round(r.height),y:Math.round(r.y)};});
});
console.log("all matches:",JSON.stringify(sizes));
const h = await page.evaluateHandle(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div,span,button')).filter(v)
    .filter(e=>/^SELECT A SERVICE TYPE$/i.test((e.innerText||"").trim()));
  return els.find(e=>{const w=e.getBoundingClientRect().width; return w>=200&&w<=400;})||null;
});
const el=h.asElement();
console.log("narrow control found:",!!el);
if(el){ await el.click(); await page.waitForTimeout(3000); }
await page.screenshot({path:"/home/me/agent-browser/fv-sd11.png"});
await b.close();
