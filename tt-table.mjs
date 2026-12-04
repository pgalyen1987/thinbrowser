import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const page = await b.contexts()[0].newPage();
try {
  await page.goto("https://www.tiktok.com/tiktokstudio/content", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(9000);
  const t = await page.evaluate(() => document.body.innerText);
  const i = t.search(/Posts \(Created on\)/);
  console.log(t.slice(i, i + 4000));
  await page.screenshot({ path: "/home/me/boss/data/tiktok-posts-0613-20261126.png", fullPage: true });
} finally { await page.close(); await b.close(); }
