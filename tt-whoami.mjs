import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
try {
  await page.goto("https://www.tiktok.com/tiktokstudio", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(6000);
  console.log("URL:", page.url());
  console.log("TITLE:", await page.title());
  // logged-in identity from the studio shell
  const txt = (await page.evaluate(() => document.body.innerText || "")).slice(0, 1200);
  console.log("--- body text (first 1200) ---\n" + txt);
  const handles = await page.evaluate(() => {
    const s = new Set();
    document.querySelectorAll('a[href*="/@"]').forEach(a => { const m = a.getAttribute("href").match(/\/@([A-Za-z0-9._]+)/); if (m) s.add("@" + m[1]); });
    const body = document.body.innerText || "";
    (body.match(/@[A-Za-z0-9._]{2,30}/g) || []).forEach(h => s.add(h));
    return [...s];
  });
  console.log("HANDLES SEEN:", JSON.stringify(handles));
  await page.screenshot({ path: "/home/me/boss/data/tiktok-studio-whoami-20261126.png", fullPage: false });
  console.log("shot: /home/me/boss/data/tiktok-studio-whoami-20261126.png");
} finally {
  await page.close();
  await b.close();
}
