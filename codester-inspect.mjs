import { chromium } from "playwright";

const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
const log = (s) => console.log(s);

await page.goto("https://www.codester.com/my-items/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(3000);

// Every link and button on the manage page, so the edit route is found rather than guessed.
const info = await page.evaluate(() => {
  const rows = [...document.querySelectorAll("tr, .item, li")];
  const hrefs = [...new Set([...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")))];
  return {
    editish: hrefs.filter((h) => /edit|update|manage|upload|file/i.test(h || "")).slice(0, 40),
    statusText: document.body.innerText.replace(/\s+/g, " ").slice(0, 1500),
  };
});
log("edit-ish hrefs: " + JSON.stringify(info.editish, null, 1));
log("---- page text ----");
log(info.statusText);
await b.close();
