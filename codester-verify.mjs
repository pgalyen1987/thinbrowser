import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
for (const p of ctx.pages()) if (/codester\.com/.test(p.url())) await p.close().catch(()=>{});
const page = await ctx.newPage();

await page.goto("https://www.codester.com/my-items/", { waitUntil:"domcontentloaded", timeout:60000 });
await page.waitForTimeout(3000);
const t = await page.evaluate(() => {
  const rows = [...document.querySelectorAll("tr")].map(r => r.innerText.replace(/\s+/g," ").trim()).filter(x=>x);
  return rows.slice(0, 12);
});
console.log("--- my-items rows ---");
t.forEach(r => console.log("  " + r));

await page.goto("https://www.codester.com/items/edit/74687/woocommerce-table-rate-shipping", { waitUntil:"domcontentloaded", timeout:60000 });
await page.waitForTimeout(2500);
const adv = await page.$('a:has-text("Advanced")'); if (adv) { await adv.click(); await page.waitForTimeout(3000); }
const pend = await page.evaluate(() => {
  const txt = document.body.innerText.replace(/\s+/g," ");
  const m = txt.match(/[^.]{0,160}(pending|under review|being reviewed|waiting|in review)[^.]{0,160}\./i);
  const mf = document.querySelector("select[name=main_file]");
  return { notice: m ? m[0].trim() : null, mainFileValue: mf ? (mf.selectedOptions[0]?.textContent.trim() || "(none)") : "no select" };
});
console.log("--- edit/advanced ---");
console.log("  pending notice: " + (pend.notice || "NONE FOUND"));
console.log("  main_file now shows: " + pend.mainFileValue);
await b.close();
