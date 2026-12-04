import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const page = await b.contexts()[0].newPage();
try {
  await page.goto("https://www.tiktok.com/tiktokstudio/content", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(8000);
  const info = await page.evaluate(() => {
    const links = [...document.querySelectorAll('a[href*="/video/"]')].map(a => a.href).slice(0, 5);
    return { url: location.href, links, text: document.body.innerText.slice(0, 900).replace(/\n+/g, " | ") };
  });
  console.log(JSON.stringify(info, null, 1));
  await page.screenshot({ path: "/home/me/boss/data/tiktok-posts-page-20261126.png" });
} finally { await page.close(); await b.close(); }
