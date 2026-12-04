import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.getByText("SELECT A SERVICE TYPE",{exact:true}).first().click({timeout:10000});
await page.waitForTimeout(2500);
const opts = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return Array.from(document.querySelectorAll('li,[role="option"]')).filter(v)
    .map(e=>(e.innerText||"").trim()).filter(t=>t&&t.length<45&&!/Overview|Pricing|Gallery|Publish|Requirements|Keyword|Repeat/.test(t)).slice(0,30);
});
console.log("service types:",JSON.stringify(opts,null,1));
await page.screenshot({path:"/home/me/agent-browser/fv-svc.png"});
await b.close();
