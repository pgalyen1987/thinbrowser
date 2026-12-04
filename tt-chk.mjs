import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const page = await b.contexts()[0].newPage();
try {
  await page.goto("https://www.tiktok.com/tiktokstudio/content", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(7000);
  console.log("URL:", page.url());
  const t = await page.evaluate(() => document.body.innerText.slice(0, 600).replace(/\n+/g, " | "));
  console.log("BODY:", t);
} finally { await page.close(); await b.close(); }
