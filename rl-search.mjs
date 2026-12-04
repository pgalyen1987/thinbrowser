import { chromium } from "playwright";
import fs from "fs";
const sub = "woocommerce";
const queries = ["pdf invoice", "packing slip", "restrict content members", "cpf cnpj", "restaurant menu reservations", "table rate shipping"];
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
await page.setViewportSize({ width: 1400, height: 950 });
const out = {};
for (const q of queries) {
  const url = `https://www.reddit.com/r/${sub}/search/?q=${encodeURIComponent(q)}&restrict_sr=1&sort=new&t=all`;
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(5000);
    const rows = await page.evaluate(() => [...document.querySelectorAll("search-telemetry-tracker, [data-testid='search-post'], shreddit-post")].map(e => {
      const t = (e.innerText || "").replace(/\s+/g, " ").trim();
      const a = e.querySelector("a[href*='/comments/']");
      return { text: t.slice(0, 220), href: a ? a.getAttribute("href") : null };
    }).filter(r => r.text.length > 20));
    const uniq = [...new Map(rows.map(r => [r.href || r.text, r])).values()];
    out[q] = { url, n: uniq.length, rows: uniq.slice(0, 12), final: page.url() };
    console.log(`\n== "${q}" -> ${uniq.length} results  (final ${page.url().slice(0, 60)}…)`);
    uniq.slice(0, 8).forEach(r => console.log("   -", r.text.slice(0, 150)));
  } catch (e) { out[q] = { url, err: String(e).slice(0, 120) }; console.log(`== "${q}" ERR ${String(e).slice(0,80)}`); }
  await page.waitForTimeout(8000);
}
fs.writeFileSync("/home/me/boss/work/week2/woo-search.json", JSON.stringify(out, null, 1));
await page.close();
await b.close();
