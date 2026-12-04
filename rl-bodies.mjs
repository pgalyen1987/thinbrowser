import { chromium } from "playwright";
import fs from "fs";
const posts = JSON.parse(fs.readFileSync("/home/me/boss/work/week2/reddit-accum.json")).woocommerce
  .filter(p => /Plugin recommendation|How do I|Getting started/i.test(p.flair || ""));
console.log("targets:", posts.length);
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
await page.setViewportSize({ width: 1400, height: 950 });
const out = [];
for (const p of posts) {
  try {
    await page.goto("https://www.reddit.com" + p.permalink, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(2200);
    const body = await page.evaluate(() => {
      const el = document.querySelector('[slot="text-body"]') || document.querySelector("shreddit-post div.md");
      return (el?.innerText || "").slice(0, 4000);
    });
    out.push({ ...p, body });
    process.stdout.write(".");
  } catch (e) { out.push({ ...p, body: "", err: String(e).slice(0, 80) }); process.stdout.write("x"); }
}
console.log("\ngot bodies:", out.filter(o => o.body.length > 20).length, "/", out.length);
fs.writeFileSync("/home/me/boss/work/week2/woo-question-bodies.json", JSON.stringify(out, null, 1));
await page.close();
await b.close();
