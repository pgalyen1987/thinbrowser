import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const opts = await page.evaluate(()=>{
  // the open menu: find the scrollable container holding "FULL STACK WEB APPLICATIONS"
  const all=Array.from(document.querySelectorAll('div,li,span'));
  const anchor=all.find(e=>(e.innerText||"").trim()==="FULL STACK WEB APPLICATIONS");
  if(!anchor) return null;
  let menu=anchor.parentElement;
  for(let i=0;i<4 && menu && menu.children.length<4;i++) menu=menu.parentElement;
  return Array.from(menu.children).map(c=>(c.innerText||"").trim()).filter(Boolean);
});
console.log(JSON.stringify(opts,null,1));
await b.close();
