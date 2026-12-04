import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
await page.goto("https://www.fiverr.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(5000);
const title = await page.title();
const url = page.url();
const body = (await page.evaluate(() => document.body.innerText || "")).slice(0, 400);
const blocked = /human touch|PRESS & HOLD|PXCR/i.test(body);
// logged-in signal: Fiverr shows an avatar / "My Business" nav when signed in
const signedIn = await page.evaluate(() => {
  const t = document.body.innerText || "";
  return /Sign in|Join\b/i.test(t) ? "SIGNED OUT (sees Sign in/Join)" : "no sign-in prompt visible";
});
console.log(JSON.stringify({ title, url, blocked, signedIn, snippet: body.replace(/\s+/g," ").slice(0,300) }, null, 1));
await page.screenshot({ path: "/tmp/claude-1000/-home-me/fdebc7b4-34b7-4c8c-a7f1-681d4e3ee6dd/scratchpad/fv.png" });
await b.close();
