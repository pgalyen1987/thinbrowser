import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.getByText("Programming & Tech > Website Development", {exact:true}).first().click({timeout:10000});
await page.waitForTimeout(3000);
const t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
console.log("after pick:", t.slice(250,1100));
const vis = await page.evaluate(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const sel=Array.from(document.querySelectorAll('[class*="select"],[role="combobox"]')).filter(v).map(e=>(e.innerText||"").trim().slice(0,60)).filter(Boolean);
  const inp=Array.from(document.querySelectorAll('input,textarea')).filter(v).map(e=>({ph:e.placeholder||"",val:e.value?.slice(0,40)||""}));
  return {sel:sel.slice(0,10),inp:inp.slice(0,10)};
});
console.log("controls:",JSON.stringify(vis,null,1));
await page.screenshot({path:"/home/me/agent-browser/fv-cat3.png"});
await b.close();
