import { chromium } from "playwright";

const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
const out = [];
try {
  await page.goto("https://www.codester.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(4000);
  out.push("home title: " + (await page.title()));
  // Logged in? the header swaps Login/Sign up for an account menu
  const txt = await page.evaluate(() => document.body.innerText.slice(0, 1200));
  out.push("has Login link: " + /\bLogin\b/.test(txt));
  out.push("has Sign up link: " + /\bSign up\b/.test(txt));
  const links = await page.evaluate(() =>
    [...document.querySelectorAll("a[href]")]
      .map((a) => a.getAttribute("href"))
      .filter((h) => /account|dashboard|seller|logout|items|upload/i.test(h || ""))
      .slice(0, 25)
  );
  out.push("account-ish links: " + JSON.stringify([...new Set(links)]));
} catch (e) {
  out.push("ERROR " + e.message.split("\n")[0]);
}
console.log(out.join("\n"));
await page.close();
await b.close();
