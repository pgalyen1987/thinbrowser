import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
async function clickText(src,maxLen=40){
  const h=await page.evaluateHandle(({src,maxLen})=>{
    const re=new RegExp(src,"i");
    const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
    const els=Array.from(document.querySelectorAll('li,div,span,button,p,label')).filter(v)
      .filter(e=>{const t=(e.innerText||"").trim();return re.test(t)&&t.length<=maxLen;});
    return els[els.length-1]||null;
  },{src,maxLen});
  const el=h.asElement(); if(!el) return false; await el.click(); return true;
}
console.log("e-commerce:", await clickText("^E-COMMERCE STORE$"));
await page.waitForTimeout(2000);
console.log("features tab:", await clickText("^WEBSITE FEATURES"));
await page.waitForTimeout(2000);
await page.screenshot({path:"/home/me/agent-browser/fv-m2.png"});
await b.close();
