import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
for (const url of [
  "https://wordpress.org/plugins/developers/",
  "https://profiles.wordpress.org/rebelstudios/#content-plugins",
]) {
  await page.goto(url, { waitUntil:"domcontentloaded", timeout:60000 });
  await page.waitForTimeout(3500);
  console.log("### " + url);
  const d = await page.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g," ");
    // anything that looks like a submission queue
    const m = t.match(/(your plugins|pending|awaiting review|in review|rejected|approved)[^.]{0,220}/gi);
    const links = [...document.querySelectorAll('a[href*="/plugins/"]')]
      .map(a=>a.getAttribute("href")).filter(h=>/rebel|shipping|event|invoice|membership|restaurant|brazil/i.test(h||""));
    return { matches: m ? [...new Set(m)].slice(0,8) : null, pluginLinks: [...new Set(links)].slice(0,20) };
  });
  console.log(JSON.stringify(d, null, 1));
}
await b.close();
