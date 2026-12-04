import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = ctx.pages().find(p => /items\/edit\/74687/.test(p.url()));
if (!page) { console.log("no edit page open"); await b.close(); process.exit(0); }
const d = await page.evaluate(() => {
  const out = [];
  for (const c of document.querySelectorAll("input[type=checkbox]")) {
    let lab = "";
    let n = c.parentElement;
    for (let i=0;i<4&&n;i++,n=n.parentElement){ const t=(n.innerText||"").replace(/\s+/g," ").trim(); if(t){lab=t.slice(0,90);break;} }
    out.push({ name: c.name||"-", id: c.id||"-", checked: c.checked, lab });
  }
  const btns = [...document.querySelectorAll("button,input[type=submit]")].map(e=>({tag:e.tagName,type:e.type,name:e.name||"-",txt:(e.innerText||e.value||"").trim().slice(0,30)}));
  return { checkboxes: out.slice(-8), buttons: btns.slice(-6) };
});
console.log(JSON.stringify(d, null, 1));
await b.close();
