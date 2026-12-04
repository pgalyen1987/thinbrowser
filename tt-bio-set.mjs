import { chromium } from "playwright";
const BIO = "Send a photo they have to solve.\nTry one, no sign-up: phuzzles.app/today/";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
let saved = false;
try {
  await page.goto("https://www.tiktok.com/@rebelstudiossoftware", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(5000);
  await page.keyboard.press("Escape").catch(()=>{});
  await page.waitForTimeout(800);

  const edit = page.locator('button:has-text("Edit profile")').first();
  await edit.waitFor({ timeout: 20000 });
  await edit.click();
  await page.waitForTimeout(3500);

  const bioBox = page.locator('textarea[placeholder="Bio"]').first();
  await bioBox.waitFor({ timeout: 15000 });
  const before = await bioBox.inputValue();
  console.log("BIO BEFORE:", JSON.stringify(before), "len", before.length);
  if (before.trim().length > 0) { console.log("ABORT: bio is NOT empty - someone set it. Not overwriting."); process.exit(3); }

  await bioBox.click();
  await bioBox.fill(BIO);
  await page.waitForTimeout(1200);
  const after = await bioBox.inputValue();
  console.log("BIO IN FIELD:", JSON.stringify(after), "len", after.length);

  // GUARD: only save if the field holds exactly what we intended
  if (after !== BIO) { console.log("ABORT: field value != intended, NOT saving."); process.exit(4); }
  console.log("GUARD PASS: field matches intended text exactly.");

  await page.screenshot({ path: "/home/me/boss/data/tiktok-bio-filled-presave-20261126.png" });

  const save = page.locator('button:has-text("Save")').first();
  await save.waitFor({ timeout: 10000 });
  const disabled = await save.isDisabled().catch(()=>null);
  console.log("Save button disabled?", disabled);
  await save.click();
  saved = true;
  await page.waitForTimeout(6000);
  const dlgGone = await page.locator('textarea[placeholder="Bio"]').count();
  console.log("bio textarea still present after save (0 = modal closed):", dlgGone);
  const toast = await page.evaluate(() => document.body.innerText.match(/[^\n]*(saved|error|too long|not allowed|try again)[^\n]*/i)?.[0] || null);
  console.log("TOAST/MSG:", toast);
  await page.screenshot({ path: "/home/me/boss/data/tiktok-bio-postsave-20261126.png" });
} catch (e) {
  console.log("ERROR:", e.message, "| saved:", saved);
  await page.screenshot({ path: "/home/me/boss/data/tiktok-bio-error-20261126.png" }).catch(()=>{});
  process.exitCode = 1;
} finally {
  await page.close();
  await b.close();
}
