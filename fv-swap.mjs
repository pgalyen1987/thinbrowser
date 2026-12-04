import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
// back to Overview step
await page.getByText("Overview",{exact:true}).first().click({timeout:10000}).catch(e=>console.log("nav err",e.message.slice(0,60)));
await page.waitForTimeout(4000);
console.log("url:",page.url());
// open the SUBcategory dropdown (second one)
const h=await page.evaluateHandle(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('div,span,button')).filter(v)
    .filter(e=>/^WEBSITE DEVELOPMENT$/i.test((e.innerText||"").trim()));
  return els[els.length-1]||null;
});
const el=h.asElement();
if(el){await el.click(); console.log("opened subcategory");}
await page.waitForTimeout(2500);
await page.screenshot({path:"/home/me/agent-browser/fv-sub.png"});
await b.close();
