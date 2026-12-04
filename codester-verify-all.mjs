import { chromium } from "playwright";
const items = [
  ["74687","woocommerce-table-rate-shipping","$44"],
  ["74615","event-tickets-with-pdf-and-qr-check-in","$39"],
  ["74897","checkout-brasil-for-woocommerce","$34"],
  ["74614","membership-and-content-restriction-for-wordpress","$39"],
  ["74613","woocommerce-pdf-invoices-and-packing-slips","$39"],
  ["74616","restaurant-pro-for-wordpress","$39"],
  ["74898","freemium-wordpress-plugin-boilerplate","$44"],
];
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
for (const p of ctx.pages()) if (/codester\.com/.test(p.url())) await p.close().catch(()=>{});
const page = await ctx.newPage();
for (const [id,slug,price] of items) {
  await page.goto(`https://www.codester.com/items/edit/${id}/${slug}`, {waitUntil:"domcontentloaded", timeout:60000});
  await page.waitForTimeout(2200);
  // The pending banner renders inside the Advanced panel, not on the General landing.
  // Checking without this click reported false for an item already CONFIRMED pending.
  const adv = await page.$('a:has-text("Advanced")');
  if (adv) { await adv.click(); await page.waitForTimeout(2500); }
  const r = await page.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g," ");
    return /submitted an item update that is waiting to be reviewed/i.test(t);
  });
  console.log(`  ${id} ${price.padEnd(4)} ${slug.slice(0,42).padEnd(44)} pending-review=${r}`);
}
await page.goto("https://www.codester.com/my-items/", {waitUntil:"domcontentloaded", timeout:60000});
await page.waitForTimeout(2500);
console.log("--- storefront still live? ---");
console.log((await page.evaluate(()=>{
  const m=document.body.innerText.replace(/\s+/g," ").match(/Name Price Sales Views Released Status.{0,520}/);
  return m?m[0]:"n/a";
})));
await b.close();
