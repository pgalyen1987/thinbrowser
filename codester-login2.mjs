import { chromium } from "playwright";

const USER = process.env.CODESTER_USER || process.env.CODESTER_EMAIL;
const PASS = process.env.CODESTER_PASS;
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
const log = (s) => console.log(s);

await page.goto("https://www.codester.com/login/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(4000);

// What is in the form, structurally? Strip every value so nothing secret can print.
const formInfo = await page.evaluate(() => {
  const f = document.querySelector("form");
  if (!f) return "no form";
  const btns = [...f.querySelectorAll("button,input[type=submit],a")].map((e) => ({
    tag: e.tagName,
    type: e.getAttribute("type"),
    name: e.getAttribute("name"),
    txt: (e.innerText || e.value || "").trim().slice(0, 30),
    onclick: !!e.getAttribute("onclick"),
  }));
  return { action: f.getAttribute("action"), method: f.getAttribute("method"), buttons: btns };
});
log("form: " + JSON.stringify(formInfo));

await page.fill("#username", USER);
await page.fill("#password", PASS);
// Native submit: Enter in the password field, which fires whatever handler the form has.
await page.press("#password", "Enter");
await page.waitForTimeout(8000);
log("url now: " + page.url());
log("title now: " + (await page.title()));

const visible = await page.evaluate(() => {
  const t = document.body.innerText.replace(/\s+/g, " ").trim();
  return t.slice(0, 900);
});
log("page text: " + visible);
await page.screenshot({ path: "/tmp/claude-1000/s/930104261892/scratchpad/codester-login.png" });
log("screenshot written");
await b.close();
