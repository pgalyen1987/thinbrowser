import { chromium } from "playwright";

const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
const log = (s) => console.log(s);

await page.goto("https://www.codester.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(3000);

// Who are we, and where does the account area live?
const nav = await page.evaluate(() => {
  const hrefs = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
  return [...new Set(hrefs.filter((h) => /account|dashboard|seller|logout|profile|my-/i.test(h || "")))].slice(0, 30);
});
log("account links: " + JSON.stringify(nav));

for (const path of ["/account/items/", "/account/", "/account/products/", "/my-items/"]) {
  try {
    await page.goto("https://www.codester.com" + path, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(2500);
    const t = await page.title();
    const is404 = /not found|404/i.test(t) || /page not found/i.test(await page.evaluate(() => document.body.innerText.slice(0, 300)));
    log(`${path} -> "${t}"${is404 ? " [404]" : ""}`);
    if (!is404 && !/login/i.test(t)) {
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll("a[href*='/items/']")]
          .map((a) => ({ href: a.getAttribute("href"), txt: (a.innerText || "").trim().slice(0, 60) }))
          .filter((r) => r.txt)
          .slice(0, 40)
      );
      if (rows.length) {
        log("  items on this page:");
        for (const r of rows) log(`    ${r.href}  ${r.txt}`);
        break;
      }
    }
  } catch (e) {
    log(`${path} -> ERROR ${e.message.split("\n")[0]}`);
  }
}
await b.close();
