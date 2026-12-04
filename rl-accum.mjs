import { chromium } from "playwright";
import fs from "fs";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const out = {};
for (const sub of process.argv.slice(2)) {
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1680, height: 1050 });
  await page.goto(`https://www.reddit.com/r/${sub}/new/`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(4000);
  const seen = new Map();
  const harvest = async () => {
    const rows = await page.evaluate(() => [...document.querySelectorAll("shreddit-post")].map(p => ({
      id: p.getAttribute("id") || p.getAttribute("permalink"),
      permalink: p.getAttribute("permalink"),
      title: p.getAttribute("post-title"),
      t: p.getAttribute("created-timestamp"),
      s: Number(p.getAttribute("score")),
      c: Number(p.getAttribute("comment-count")),
      flair: (p.querySelector("shreddit-post-flair")?.innerText || "").trim(),
    })));
    for (const r of rows) if (r.id) seen.set(r.id, r);
  };
  await harvest();
  for (let i = 0; i < 14 && seen.size < 120; i++) {
    await page.mouse.wheel(0, 3000);
    await page.waitForTimeout(900);
    await harvest();
  }
  const posts = [...seen.values()].filter(p => p.t).sort((a, b) => Date.parse(b.t) - Date.parse(a.t));
  out[sub] = posts;
  const now = Date.now();
  const days = (Date.parse(posts[0].t) - Date.parse(posts[posts.length - 1].t)) / 864e5;
  const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  console.log(`== r/${sub}: ${posts.length} posts, newest ${posts[0].t.slice(0,16)}, oldest ${posts[posts.length-1].t.slice(0,16)} (${days.toFixed(1)}d) = ${(posts.length/days).toFixed(1)}/day`);
  console.log(`   median score ${med(posts.map(p=>p.s))}, median comments ${med(posts.map(p=>p.c))}, 0-comment ${posts.filter(p=>p.c===0).length}/${posts.length}`);
  const fl = {};
  posts.forEach(p => { const k = p.flair || "(none)"; fl[k] = (fl[k]||0)+1; });
  console.log("   flairs:", JSON.stringify(fl));
  await page.close();
}
fs.writeFileSync("/home/me/boss/work/week2/reddit-accum.json", JSON.stringify(out, null, 1));
await b.close();
