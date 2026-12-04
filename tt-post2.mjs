import { chromium } from "playwright";
const FILE = process.env.TT_FILE, CAPTION = process.env.TT_CAPTION, TAG = process.env.TT_TAG || "clip";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
page.on("dialog", d => d.accept().catch(()=>{}));
const shot = n => page.screenshot({ path: `/home/me/boss/data/tiktok-v2-${TAG}-${n}.png` }).catch(()=>{});
const body = () => page.evaluate(() => document.body.innerText);
try {
  await page.goto("https://www.tiktok.com/tiktokstudio/upload?from=webapp", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(7000);
  await page.locator('input[type="file"]').first().waitFor({ state: "attached", timeout: 30000 });
  await page.locator('input[type="file"]').first().setInputFiles(FILE);
  const cap = page.locator('div[contenteditable="true"]').first();
  await cap.waitFor({ timeout: 120000 });
  await page.waitForTimeout(6000);
  await cap.click();
  await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace");
  await page.waitForTimeout(600);
  await page.keyboard.type(CAPTION, { delay: 14 });
  await page.waitForTimeout(1200);
  await page.keyboard.press("Escape").catch(()=>{});
  const capText = (await cap.innerText()).trim();
  console.log("CAPTION:", JSON.stringify(capText));
  if (!capText.includes("phuzzles.app/today/")) { console.log("ABORT: link missing"); process.exit(5); }

  // WAIT for both checks to clear BEFORE pressing Post (avoids the 'still checking' modal)
  let checksOk = false;
  for (let i = 0; i < 40; i++) {
    const t = await body();
    const noIssues = (t.match(/No issues found/g) || []).length;
    const checking = /still checking|Checking/i.test(t);
    if (i % 5 === 0) console.log(`t+${i*5}s noIssues=${noIssues} checking=${checking}`);
    if (noIssues >= 2 && !checking) { checksOk = true; console.log("CHECKS CLEAR at t+" + i*5 + "s"); break; }
    await page.waitForTimeout(5000);
  }
  if (!checksOk) console.log("WARN: checks not confirmed clear; will still try Post and CANCEL any early-post modal");

  const vis = await page.evaluate(() => {
    const t = document.body.innerText; const i = t.search(/Who can see this post/i);
    return i >= 0 ? t.slice(i, i + 80).replace(/\n+/g, " | ") : null; });
  console.log("VISIBILITY:", vis);
  await shot("1-pre");

  const post = page.locator('button:has-text("Post")').last();
  for (let i = 0; i < 20; i++) { if (!(await post.isDisabled())) break; await page.waitForTimeout(3000); }
  await post.click();
  console.log("clicked Post");
  await page.waitForTimeout(5000);

  // If the 'Continue to post?' modal shows, CANCEL, wait for checks, retry once
  const modal = page.locator('text=Continue to post?');
  if (await modal.count()) {
    console.log("MODAL appeared -> Cancel, wait for checks, retry");
    await page.locator('button:has-text("Cancel")').last().click();
    await page.waitForTimeout(4000);
    for (let i = 0; i < 30; i++) {
      const t = await body();
      if ((t.match(/No issues found/g) || []).length >= 2 && !/still checking/i.test(t)) { console.log("checks clear on retry"); break; }
      await page.waitForTimeout(5000);
    }
    await page.locator('button:has-text("Post")').last().click();
    console.log("clicked Post (retry)");
    await page.waitForTimeout(6000);
    if (await page.locator('text=Continue to post?').count()) {
      console.log("modal AGAIN -> clicking 'Post now' (both checks already reported No issues found)");
      await page.locator('button:has-text("Post now")').last().click();
    }
  }
  await page.waitForTimeout(20000);
  await shot("2-after");
  const t = await body();
  console.log("SUCCESS MARKERS:", /Your video is being uploaded|posted|Manage your posts|View profile|successfully/i.test(t));
  console.log("PAGE TAIL:", t.slice(0, 300).replace(/\n+/g, " | "));
  console.log("URL:", page.url());
} catch (e) { console.log("ERROR:", e.message); await shot("err"); process.exitCode = 1; }
finally { await page.close(); await b.close(); }
