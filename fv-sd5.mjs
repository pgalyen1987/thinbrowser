import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const h = await page.evaluateHandle(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div')).filter(v)
    .filter(e=>/^WEBSITE DEVELOPMENT$/i.test((e.innerText||"").trim()));
  const outer=els.find(e=>Math.round(e.getBoundingClientRect().width)===250);
  if(outer) outer.scrollIntoView({block:"center"});
  return outer||null;
});
const el=h.asElement();
if(!el){console.log("no control");process.exit(1);}
await page.waitForTimeout(1500);
await el.click();
await page.waitForTimeout(3000);
const ok = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('li,div,span')).filter(v)
    .filter(e=>(e.innerText||"").trim()==="SOFTWARE DEVELOPMENT");
  if(!els.length) return false;
  els[els.length-1].click(); return true;
});
console.log("clicked SOFTWARE DEVELOPMENT:",ok);
await page.waitForTimeout(6000);
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
console.log("oops:",/issue with managing your Gig/i.test(t),"| blocked:",/human touch|PXCR/i.test(t));
const i=t.indexOf("Category");
console.log(t.slice(i,i+300));
await page.screenshot({path:"/home/me/agent-browser/fv-sd5.png"});
await b.close();
