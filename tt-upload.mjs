import { chromium } from "playwright";
const FILE = process.env.TT_FILE;
const CAPTION = process.env.TT_CAPTION;
const DO_POST = process.env.TT_POST === "1";
const TAG = process.env.TT_TAG || "clip";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
page.on("dialog", d => d.accept().catch(()=>{}));
const shot = n => page.screenshot({ path: `/home/me/boss/data/tiktok-up-${TAG}-${n}.png` }).catch(()=>{});
try {
  await page.goto("https://www.tiktok.com/tiktokstudio/upload?from=webapp", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(8000);
  console.log("URL:", page.url());
  if (/\/login/.test(page.url())) { console.log("ABORT: redirected to login"); process.exit(2); }

  const input = page.locator('input[type="file"]').first();
  await input.waitFor({ state: "attached", timeout: 30000 });
  await input.setInputFiles(FILE);
  console.log("file set:", FILE);

  // wait for the editor to appear (caption box)
  const cap = page.locator('div[contenteditable="true"]').first();
  await cap.waitFor({ timeout: 120000 });
  await page.waitForTimeout(6000);
  await shot("1-loaded");

  // clear whatever auto-filled (TikTok prefills the filename) and type ours
  await cap.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Backspace");
  await page.waitForTimeout(800);
  await page.keyboard.type(CAPTION, { delay: 18 });
  await page.waitForTimeout(1500);
  await page.keyboard.press("Escape").catch(()=>{}); // dismiss any hashtag dropdown
  await page.waitForTimeout(800);
  const capText = (await cap.innerText()).trim();
  console.log("CAPTION IN BOX:", JSON.stringify(capText));

  // visibility
  const vis = await page.evaluate(() => {
    const t = document.body.innerText;
    const m = t.match(/Who can watch this video[\s\S]{0,120}/);
    return m ? m[0].replace(/\n+/g, " | ") : null;
  });
  console.log("VISIBILITY BLOCK:", vis);
  await shot("2-captioned");

  if (!DO_POST) { console.log("DRY RUN - not posting."); process.exit(0); }

  if (!capText.includes("phuzzles.app/today/")) { console.log("ABORT: caption missing link, not posting."); process.exit(5); }

  const post = page.locator('button:has-text("Post")').last();
  await post.waitFor({ timeout: 20000 });
  for (let i = 0; i < 30; i++) { if (!(await post.isDisabled())) break; await page.waitForTimeout(4000); }
  console.log("Post disabled?", await post.isDisabled());
  await post.click();
  console.log("clicked Post");
  await page.waitForTimeout(15000);
  await shot("3-posted");
  const after = await page.evaluate(() => document.body.innerText.slice(0, 500).replace(/\n+/g, " | "));
  console.log("AFTER:", after);
  console.log("URL now:", page.url());
} catch (e) {
  console.log("ERROR:", e.message);
  await shot("err");
  process.exitCode = 1;
} finally { await page.close(); await b.close(); }
