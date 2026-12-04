import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const decl = await page.evaluate(()=>{
  const cbs=Array.from(document.querySelectorAll('input[type=checkbox]'));
  for(const cb of cbs){
    const t=(cb.closest('label')?.innerText||cb.parentElement?.innerText||"");
    if(/I declare/i.test(t)){ if(!cb.checked) cb.click(); return cb.checked; }
  }
  return "not found";
});
console.log("declaration checked:",decl);
await page.waitForTimeout(800);
// re-read to confirm (value != checked lesson)
const confirm = await page.evaluate(()=>{
  const cbs=Array.from(document.querySelectorAll('input[type=checkbox]'));
  for(const cb of cbs){const t=(cb.closest('label')?.innerText||cb.parentElement?.innerText||"");
    if(/I declare/i.test(t)) return cb.checked;}
  return null;
});
console.log("confirmed:",confirm);
await page.getByRole("button",{name:/Save & Continue/i}).first().click({timeout:10000});
await page.waitForTimeout(6000);
console.log("url:",page.url());
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
const i=t.indexOf("Publish");
console.log("step text:", t.slice(i, i+500));
await page.screenshot({path:"/home/me/agent-browser/fv-step2.png"});
await b.close();
