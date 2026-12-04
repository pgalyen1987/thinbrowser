import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
await page.goto("https://wordpress.org/plugins/developers/", { waitUntil:"domcontentloaded", timeout:60000 });
await page.waitForTimeout(3500);
const d = await page.evaluate(() => {
  const t = document.body.innerText.replace(/\s+/g," ");
  const prof = document.querySelector('a[href*="profiles.wordpress.org"]');
  return {
    title: document.title,
    loggedIn: /log out|logout|howdy|my profile/i.test(t) || !!prof,
    who: prof ? prof.getAttribute("href") : null,
    hasAddForm: /add your plugin|submit a plugin/i.test(t),
    snippet: t.slice(0, 400),
  };
});
console.log(JSON.stringify(d, null, 1));
await b.close();
