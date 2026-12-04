import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222",{timeout:60000});
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const decl = await page.evaluate(()=>{
  for(const cb of Array.from(document.querySelectorAll('input[type=checkbox]'))){
    const t=(cb.closest('label')?.innerText||cb.parentElement?.innerText||"");
    if(/I declare/i.test(t)){ if(!cb.checked) cb.click(); return cb.checked; }
  }
  return "not found";
});
console.log("declaration:",decl);
await page.waitForTimeout(1000);
await page.getByRole("button",{name:/Save & Continue/i}).first().click({timeout:15000});
await page.waitForTimeout(8000);
console.log("url:",page.url());
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
console.log("blocked:",/human touch|PXCR/i.test(t),"| oops:",/issue with managing/i.test(t));
const i=t.indexOf("Scope & Pricing");
console.log(t.slice(i,i+600));
await page.screenshot({path:"/home/me/agent-browser/fv-price3.png"});
await b.close();
