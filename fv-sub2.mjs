import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.goto("https://www.fiverr.com/users/rebel_studios_/manage_gigs/build-or-fix-a-custom-woocommerce-plugin/edit?wizard=0&tab=general",{waitUntil:"domcontentloaded",timeout:45000});
await page.waitForTimeout(5000);
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
const i=t.indexOf("Gig title");
console.log("on overview:", i>-1, "| url:",page.url());
console.log(t.slice(i,i+260));
// click the Software Development suggested category link
const ok = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const els=Array.from(document.querySelectorAll('a,div,span')).filter(v)
    .filter(e=>(e.innerText||"").trim()==="Programming & Tech > Software Development");
  if(els.length){els[els.length-1].click();return true;}
  return false;
});
console.log("switched to Software Development:",ok);
await page.waitForTimeout(3500);
const t2=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
const j=t2.indexOf("Service type");
console.log(t2.slice(j,j+300));
await page.screenshot({path:"/home/me/agent-browser/fv-sd.png"});
await b.close();
