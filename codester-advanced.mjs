import { chromium } from "playwright";

const url = process.argv[2];
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
const log = (s) => console.log(s);

await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(3000);
const adv = await page.$('a:has-text("Advanced"), .nav a:has-text("Advanced")');
if (!adv) { log("no Advanced link"); await b.close(); process.exit(0); }
await adv.click();
await page.waitForTimeout(4000);
log("url: " + page.url());

const info = await page.evaluate(() => {
  const zips = document.body.innerText.match(/[\w.\- ]+\.zip/g);
  return {
    fileInputs: [...document.querySelectorAll("input[type=file]")].map((i) => ({
      name: i.name, id: i.id, accept: i.accept, hidden: i.offsetParent === null,
    })),
    zipsMentioned: zips ? [...new Set(zips)] : null,
    text: document.body.innerText.replace(/\s+/g, " ").slice(0, 1200),
  };
});
log(JSON.stringify(info, null, 1));
await page.screenshot({ path: "/tmp/claude-1000/s/930104261892/scratchpad/codester-adv.png", fullPage: true });
await b.close();
