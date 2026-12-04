import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.goto("https://www.fiverr.com/users/rebel_studios_/manage_gigs/build-or-fix-a-custom-woocommerce-plugin/edit?wizard=1",{waitUntil:"domcontentloaded",timeout:45000});
await page.waitForTimeout(5000);
const info = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const nums=Array.from(document.querySelectorAll('input[type=number]')).filter(v);
  const sels=Array.from(document.querySelectorAll('select')).filter(v);
  return {
    nums: nums.map(n=>({val:n.value, max:n.max||"", min:n.min||"", top:Math.round(n.getBoundingClientRect().top)})),
    sels: sels.map(s=>({val:s.value, first:Array.from(s.options).slice(0,6).map(o=>o.text.trim()), top:Math.round(s.getBoundingClientRect().top)}))
  };
});
console.log(JSON.stringify(info,null,1).slice(0,2000));
await b.close();
