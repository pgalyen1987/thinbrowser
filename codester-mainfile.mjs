import { chromium } from "playwright";

// Which file is CURRENTLY attached to each item. The pending banner clearing is ambiguous
// (approved and rejected both clear it), so read the selected main_file instead: if the
// *-kit / rebuilt zip is selected, that update landed; if the pre-12-03 file is still
// selected, that item's update was refused.
const items = [
  ["74687", "woocommerce-table-rate-shipping"],
  ["74615", "event-tickets-with-pdf-and-qr-check-in"],
  ["74897", "checkout-brasil-for-woocommerce"],
  ["74614", "membership-and-content-restriction-for-wordpress"],
  ["74613", "woocommerce-pdf-invoices-and-packing-slips"],
  ["74616", "restaurant-pro-for-wordpress"],
  ["74898", "freemium-wordpress-plugin-boilerplate"],
];

const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
for (const p of ctx.pages()) if (/codester\.com/.test(p.url())) await p.close().catch(() => {});
const page = await ctx.newPage();

for (const [id, slug] of items) {
  await page.goto(`https://www.codester.com/items/edit/${id}/${slug}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1800);
  const adv = await page.$('a:has-text("Advanced")');
  if (adv) { await adv.click(); await page.waitForTimeout(2200); }
  const r = await page.evaluate(() => {
    const s = document.querySelector("select[name=main_file]");
    if (!s) return { err: "no main_file select" };
    const sel = s.options[s.selectedIndex];
    return {
      selected: sel ? sel.textContent.replace(/\s+/g, " ").trim() : "(none)",
      all: [...s.options].map((o) => o.textContent.replace(/\s+/g, " ").trim()).filter(Boolean),
    };
  });
  console.log(`${id} ${slug.slice(0, 38).padEnd(40)}`);
  if (r.err) { console.log("   " + r.err); continue; }
  console.log(`   SELECTED: ${r.selected}`);
  for (const o of r.all) if (o !== r.selected) console.log(`   also:     ${o}`);
}
await b.close();
