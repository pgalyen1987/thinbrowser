import { chromium } from "playwright";

// Read every item's REVIEW STATE, not just the pending banner: a rejection clears the
// "waiting to be reviewed" notice, so its absence alone is ambiguous. Capture the status
// column and any alert/notice text on both panels so a decline is visible either way.
const items = [
  ["74687", "woocommerce-table-rate-shipping"],
  ["74615", "event-tickets-with-pdf-and-qr-check-in"],
  ["74897", "checkout-brasil-for-woocommerce"],
  ["74614", "membership-and-content-restriction-for-wordpress"],
  ["74613", "woocommerce-pdf-invoices-and-packing-slips"],
  ["74616", "restaurant-pro-for-wordpress"],
  ["74898", "freemium-wordpress-plugin-boilerplate"], // untouched = negative control
];

const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
for (const p of ctx.pages()) if (/codester\.com/.test(p.url())) await p.close().catch(() => {});
const page = await ctx.newPage();

// 1. The seller item table, with its Status column, verbatim.
await page.goto("https://www.codester.com/my-items/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(2500);
const table = await page.evaluate(() => {
  const rows = [];
  for (const tr of document.querySelectorAll("tr")) {
    const cells = [...tr.querySelectorAll("td,th")].map((td) => td.innerText.replace(/\s+/g, " ").trim());
    if (cells.length > 2) rows.push(cells);
  }
  return rows;
});
console.log("=== MY ITEMS TABLE ===");
for (const r of table) console.log("  " + r.join(" | ").slice(0, 170));

// Anything that looks like a site-level notice on the dashboard.
const dashNotice = await page.evaluate(() =>
  [...document.querySelectorAll(".alert,.notice,.message,[class*=alert],[class*=notice]")]
    .map((e) => e.innerText.replace(/\s+/g, " ").trim())
    .filter((t) => t.length > 8 && t.length < 600)
);
if (dashNotice.length) console.log("=== DASHBOARD NOTICES ===\n  " + dashNotice.join("\n  "));

// 2. Per item: both panels, every notice, plus the explicit pending test.
console.log("\n=== PER ITEM ===");
for (const [id, slug] of items) {
  await page.goto(`https://www.codester.com/items/edit/${id}/${slug}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(2000);
  const grab = () =>
    page.evaluate(() => {
      const t = document.body.innerText.replace(/\s+/g, " ");
      const notices = [...document.querySelectorAll(".alert,.notice,.message,[class*=alert],[class*=notice]")]
        .map((e) => e.innerText.replace(/\s+/g, " ").trim())
        .filter((x) => x.length > 8 && x.length < 600);
      return {
        pending: /submitted an item update that is waiting to be reviewed/i.test(t),
        // Words a decline would use. Deliberately broad; printed verbatim so I read it, not a boolean.
        badWords: (t.match(/[^.]{0,160}(rejected|declined|not approved|disapproved|resubmit|suspended|removed|violat\w+|does not meet)[^.]{0,160}/gi) || []).slice(0, 4),
        notices,
      };
    });
  const gen = await grab();
  const adv = await page.$('a:has-text("Advanced")');
  if (adv) { await adv.click(); await page.waitForTimeout(2200); }
  const a = await grab();
  console.log(`  ${id} ${slug.slice(0, 40).padEnd(42)} pending=${a.pending}`);
  const all = [...new Set([...gen.notices, ...a.notices])];
  for (const n of all) console.log(`      notice: ${n.slice(0, 300)}`);
  for (const w of [...new Set([...gen.badWords, ...a.badWords])]) console.log(`      WORD:   ${w.trim().slice(0, 300)}`);
}
await b.close();
