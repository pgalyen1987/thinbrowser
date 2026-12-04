import { chromium } from "playwright";
const FILE = process.env.TT_FILE, CAPTION = process.env.TT_CAPTION, TAG = process.env.TT_TAG || "clip";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
page.on("dialog", d => d.accept().catch(()=>{}));
const shot = n => page.screenshot({ path: `/home/me/boss/data/tiktok-post-${TAG}-${n}.png`, fullPage: true }).catch(()=>{});
try {
  await page.goto("https://www.tiktok.com/tiktokstudio/upload?from=webapp", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(8000);
  if (/\/login/.test(page.url())) { console.log("ABORT: login redirect"); process.exit(2); }
  await page.locator('input[type="file"]').first().waitFor({ state: "attached", timeout: 30000 });
  await page.locator('input[type="file"]').first().setInputFiles(FILE);
  const cap = page.locator('div[contenteditable="true"]').first();
  await cap.waitFor({ timeout: 120000 });
  await page.waitForTimeout(7000);
  await cap.click();
  await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace");
  await page.waitForTimeout(700);
  await page.keyboard.type(CAPTION, { delay: 16 });
  await page.waitForTimeout(1500);
  await page.keyboard.press("Escape").catch(()=>{});
  const capText = (await cap.innerText()).trim();
  console.log("CAPTION:", JSON.stringify(capText));

  // --- visibility: scroll the details pane and read every candidate control ---
  await page.mouse.move(900, 600);
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 500); await page.waitForTimeout(400); }
  await page.waitForTimeout(1500);
  const visInfo = await page.evaluate(() => {
    const txt = document.body.innerText;
    const idx = txt.search(/who can (watch|view)|visibility|audience/i);
    const near = idx >= 0 ? txt.slice(idx, idx + 260).replace(/\n+/g, " | ") : null;
    const selects = [...document.querySelectorAll('select')].map(s => ({ val: s.value, opts: [...s.options].map(o=>o.text) }));
    const combos = [...document.querySelectorAll('[role="combobox"],[class*="select"]')]
      .map(e => (e.innerText||"").trim().replace(/\n+/g," | ")).filter(t=>t && t.length<80).slice(0,10);
    return { near, selects, combos };
  });
  console.log("VISIBILITY:", JSON.stringify(visInfo, null, 1));
  await shot("1-beforepost");

  if (!capText.includes("phuzzles.app/today/")) { console.log("ABORT: link missing"); process.exit(5); }

  const post = page.locator('button:has-text("Post")').last();
  await post.waitFor({ timeout: 20000 });
  for (let i = 0; i < 30; i++) { if (!(await post.isDisabled())) break; await page.waitForTimeout(4000); }
  if (await post.isDisabled()) { console.log("ABORT: Post still disabled"); await shot("disabled"); process.exit(6); }
  await post.click();
  console.log("clicked Post at", new Date().toISOString());
  await page.waitForTimeout(18000);
  await shot("2-afterpost");
  console.log("URL now:", page.url());
  console.log("PAGE:", (await page.evaluate(() => document.body.innerText.slice(0,400).replace(/\n+/g," | "))));
} catch (e) { console.log("ERROR:", e.message); await shot("err"); process.exitCode = 1; }
finally { await page.close(); await b.close(); }
