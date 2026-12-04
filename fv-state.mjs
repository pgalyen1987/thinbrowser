import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages = [];
for (const c of b.contexts()) for (const p of c.pages()) pages.push(p);
const page = pages.find(p => p.url().includes("fiverr.com"));
if (!page) { console.log("no fiverr tab found:", pages.map(p=>p.url())); process.exit(1); }
const text = (await page.evaluate(() => document.body.innerText || "")).replace(/\s+/g," ");
console.log("url:", page.url());
console.log("blocked:", /human touch|PRESS & HOLD|PXCR/i.test(text));
console.log("sees Join/Sign in:", /\bJoin\b|\bSign in\b/i.test(text.slice(0,2000)));
const nav = await page.evaluate(() => {
  const pick = s => Array.from(document.querySelectorAll(s)).map(e=>(e.innerText||e.getAttribute("aria-label")||"").trim()).filter(Boolean).slice(0,12);
  return { header: pick("header a, header button").slice(0,14) };
});
console.log("header:", JSON.stringify(nav.header));
console.log("first 220 chars:", text.slice(0,220));
await page.screenshot({ path: "/home/me/agent-browser/fv-state.png" });
await b.close();
