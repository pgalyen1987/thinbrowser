import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
async function clickText(re, maxLen=30){
  const h = await page.evaluateHandle(({src,maxLen})=>{
    const re=new RegExp(src,"i");
    const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
    const els=Array.from(document.querySelectorAll('li,div,span,button,p')).filter(v)
      .filter(e=>{const t=(e.innerText||"").trim(); return re.test(t)&&t.length<=maxLen;});
    return els[els.length-1]||null;
  },{src:re.source,maxLen});
  const el=h.asElement(); if(!el) return false;
  await el.click(); return true;
}
console.log("clicked WORDPRESS:", await clickText(/^wordpress$/i));
await page.waitForTimeout(2500);
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
const i=t.indexOf("Service type");
console.log(t.slice(i,i+600));
await page.screenshot({path:"/home/me/agent-browser/fv-wp.png"});
await b.close();
