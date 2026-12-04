import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const page = await b.contexts()[0].newPage();
try {
  await page.goto("https://www.tiktok.com/tiktokstudio/content", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(9000);
  const rows = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('a[href*="/video/"]').forEach(a => {
      const m = a.href.match(/\/video\/(\d+)/); if (!m) return;
      if (out.some(o => o.id === m[1])) return;
      let r = a.closest('div[class*="row"], tr, li'); let n = 0;
      while (r && r.innerText.trim().length < 40 && n++ < 6) r = r.parentElement;
      out.push({ id: m[1], url: `https://www.tiktok.com/@rebelstudiossoftware/video/${m[1]}`, row: (r ? r.innerText : "").replace(/\n+/g, " | ").slice(0, 300) });
    });
    return out.slice(0, 6);
  });
  console.log(JSON.stringify(rows, null, 1));
  await page.screenshot({ path: "/home/me/boss/data/tiktok-posts-0725-20261126.png" });
} finally { await page.close(); await b.close(); }
