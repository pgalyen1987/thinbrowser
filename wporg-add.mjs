import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
await page.goto("https://wordpress.org/plugins/developers/add/", { waitUntil:"domcontentloaded", timeout:60000 });
await page.waitForTimeout(3500);
const d = await page.evaluate(() => {
  const t = document.body.innerText.replace(/\s+/g," ");
  return {
    title: document.title,
    fileInputs: [...document.querySelectorAll("input[type=file]")].map(i=>({name:i.name,accept:i.accept})),
    checkboxes: [...document.querySelectorAll("input[type=checkbox]")].map(i=>({name:i.name,id:i.id})),
    buttons: [...document.querySelectorAll("button,input[type=submit]")].map(e=>(e.innerText||e.value||"").trim()).filter(Boolean),
    text: t.slice(0, 1400),
  };
});
console.log(JSON.stringify(d, null, 1));
await b.close();
