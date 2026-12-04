import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const box = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div,span,button')).filter(v)
    .filter(e=>/^SELECT A SERVICE TYPE$/i.test((e.innerText||"").trim()));
  if(!els.length) return null;
  const outer=els.reduce((a,c)=>c.getBoundingClientRect().width>a.getBoundingClientRect().width?c:a);
  const r=outer.getBoundingClientRect();
  return {x:r.x+r.width/2, y:r.y+r.height/2, w:r.width, h:r.height};
});
console.log("box:",JSON.stringify(box));
if(box){ await page.mouse.click(box.x,box.y); await page.waitForTimeout(3000); }
await page.screenshot({path:"/home/me/agent-browser/fv-sd10.png"});
await b.close();
