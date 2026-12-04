import { chromium } from "playwright";

const items = [
  ["74687", "woocommerce-table-rate-shipping"],
  ["74615", "event-tickets-with-pdf-and-qr-check-in"],
  ["74614", "membership-and-content-restriction-for-wordpress"],
  ["74613", "woocommerce-pdf-invoices-and-packing-slips"],
  ["74616", "restaurant-pro-for-wordpress"],
  ["74897", "checkout-brasil-for-woocommerce"],
  ["74898", "freemium-wordpress-plugin-boilerplate"],
];

const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();

for (const [id, slug] of items) {
  try {
    await page.goto(`https://www.codester.com/items/${id}/${slug}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(2500);
    const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
    const hits = [];
    for (const re of [
      /[^.]{0,110}(free (parent|plugin)|parent plugin)[^.]{0,110}\./gi,
      /[^.]{0,90}wordpress\.org[^.]{0,90}\./gi,
      /[^.]{0,80}(both are in this|this zip (includes|contains))[^.]{0,120}\./gi,
    ]) {
      const m = t.match(re);
      if (m) hits.push(...m.slice(0, 3));
    }
    console.log(`\n### ${id} ${slug}`);
    if (hits.length) hits.forEach((h) => console.log("   " + h.trim()));
    else console.log("   (no mention of a free/parent plugin or wordpress.org)");
  } catch (e) {
    console.log(`### ${id} ERROR ${e.message.split("\n")[0]}`);
  }
}
await b.close();
