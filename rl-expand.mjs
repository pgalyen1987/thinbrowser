import { chromium } from "playwright";
import fs from "fs";
const sub = process.argv[2];
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
await page.setViewportSize({ width: 1680, height: 1050 });
await page.goto(`https://www.reddit.com/r/${sub}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(5000);
// locate the rules container and list its child structure
const struct = await page.evaluate(() => {
  const label = [...document.querySelectorAll("div")].find(d => /RULES$/i.test((d.firstChild && d.firstChild.textContent || "").trim()) || /^R\/.*RULES\n/i.test((d.innerText||"")));
  if (!label) return { found: false };
  const html = label.innerHTML;
  return { found: true, cls: String(label.className), htmlHead: html.slice(0, 2500) };
});
console.log("struct:", JSON.stringify(struct).slice(0, 3000));
// expand: click every element with aria-expanded=false inside the right sidebar, plus set details open
const n = await page.evaluate(() => {
  let clicked = 0;
  const side = document.querySelector(".right-sidebar") || document.body;
  side.querySelectorAll("details").forEach(d => { if (!d.open) { d.open = true; clicked++; } });
  side.querySelectorAll('[aria-expanded="false"], summary, faceplate-expandable').forEach(e => { try { e.click(); clicked++; } catch {} });
  return clicked;
});
await page.waitForTimeout(2000);
const rules = await page.evaluate(() => {
  const side = document.querySelector(".right-sidebar");
  if (!side) return null;
  const t = side.innerText;
  const i = t.toUpperCase().indexOf("RULES");
  return t.slice(i, i + 6000);
});
console.log("expanded elems:", n);
console.log("----RULES----\n" + rules);
fs.writeFileSync(`/home/me/boss/work/week2/${sub}-rules-expanded.txt`, rules || "");
await page.screenshot({ path: `/home/me/boss/work/week2/${sub}-rules.png`, fullPage: false });
await page.close();
await b.close();
