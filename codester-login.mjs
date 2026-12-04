import { chromium } from "playwright";

const EMAIL = process.env.CODESTER_USER || process.env.CODESTER_EMAIL;
const PASS = process.env.CODESTER_PASS;
if (!EMAIL || !PASS) {
  console.log("MISSING CREDS in env");
  process.exit(1);
}

const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
const log = (s) => console.log(s);

try {
  await page.goto("https://www.codester.com/login/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(5000);
  log("login page title: " + (await page.title()));
  if (/just a moment|security verification/i.test(await page.title())) {
    log("CLOUDFLARE on /login/ in this profile too — waiting 30s to see if it self-clears");
    await page.waitForTimeout(30000);
    log("after wait: " + (await page.title()));
  }
  const fields = await page.evaluate(() =>
    [...document.querySelectorAll("input")].map((i) => ({
      type: i.type,
      name: i.name,
      id: i.id,
      ph: i.placeholder,
    }))
  );
  log("inputs: " + JSON.stringify(fields));

  const emailSel = 'input[type=email], input[name*=email i], input[name=username], input[name=login]';
  const passSel = 'input[type=password]';
  if (!(await page.$(emailSel)) || !(await page.$(passSel))) {
    log("NO LOGIN FORM FOUND — stopping without submitting");
  } else {
    await page.fill(emailSel, EMAIL);
    await page.fill(passSel, PASS);
    await Promise.all([
      page.waitForLoadState("domcontentloaded", { timeout: 60000 }).catch(() => {}),
      page.click('button[type=submit], input[type=submit], button:has-text("Log in"), button:has-text("Login")'),
    ]);
    await page.waitForTimeout(6000);
    log("after submit url: " + page.url());
    log("after submit title: " + (await page.title()));
    const txt = await page.evaluate(() => document.body.innerText.slice(0, 600));
    log("still shows Login link: " + /\bLogin\b/.test(txt));
    log("shows Logout/My account: " + /logout|my account|dashboard/i.test(txt));
    const err = await page.evaluate(() => {
      const t = document.body.innerText;
      const m = t.match(/(incorrect|invalid|wrong|not match|failed|captcha|blocked)[^\n]{0,120}/i);
      return m ? m[0] : null;
    });
    if (err) log("page message: " + err);
  }
} catch (e) {
  log("ERROR " + e.message.split("\n")[0]);
}
await b.close();
