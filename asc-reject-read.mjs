import { chromium } from "playwright";

// The Resolution Center text is in NO App Store Connect API endpoint, so it has to be read from
// a signed-in session. Check whether the drive profile has one before concluding it is owner-gated
// (the mistake recorded in play-console-automation: a dead port is not a gated service).
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
for (const p of ctx.pages()) if (/apple\.com/.test(p.url())) await p.close().catch(() => {});
const page = await ctx.newPage();

await page.goto("https://appstoreconnect.apple.com/apps", { waitUntil: "domcontentloaded", timeout: 70000 });
await page.waitForTimeout(6000);
console.log("url:   " + page.url());
console.log("title: " + (await page.title()));
const txt = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 700));
console.log("body:  " + txt);
const signedIn = !/sign in|sign-in|apple id/i.test(txt) && /apps|app store connect/i.test(txt);
console.log("looks signed in: " + signedIn);
await page.screenshot({ path: "/tmp/claude-1000/s/930104261892/scratchpad/asc-apps.png" });
await b.close();
