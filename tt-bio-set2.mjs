import { chromium } from "playwright";
const BIO = process.env.TT_BIO ?? "Send a photo they have to solve.\nTry one, no sign-up: phuzzles.app/today/";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
const hits = [];
page.on("response", async r => {
  const u = r.url();
  if (/update|profile|passport|user\/info|nickname|signature/i.test(u) && r.request().method() !== "GET") {
    let body = null;
    try { body = (await r.text()).slice(0, 600); } catch {}
    hits.push({ status: r.status(), url: u.slice(0, 140), body });
  }
});
try {
  await page.goto("https://www.tiktok.com/@rebelstudiossoftware", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(5000);
  await page.locator('button:has-text("Edit profile")').first().click();
  await page.waitForTimeout(3500);
  const bioBox = page.locator('textarea[placeholder="Bio"]').first();
  await bioBox.waitFor({ timeout: 15000 });
  const before = await bioBox.inputValue();
  console.log("BIO BEFORE:", JSON.stringify(before));
  await bioBox.click();
  await bioBox.fill(BIO);
  await page.waitForTimeout(1000);
  const after = await bioBox.inputValue();
  if (after !== BIO) { console.log("ABORT: field mismatch"); process.exit(4); }
  console.log("GUARD PASS. Attempting save with:", JSON.stringify(BIO));
  await page.locator('button:has-text("Save")').first().click();
  await page.waitForTimeout(7000);
  const modalOpen = await page.locator('textarea[placeholder="Bio"]').count();
  console.log("modal still open?", modalOpen ? "YES (save failed)" : "NO (save went through)");
  console.log("--- NETWORK (non-GET, profile-ish) ---");
  for (const h of hits) console.log(h.status, h.url, "\n   body:", h.body);
  await page.screenshot({ path: "/home/me/boss/data/tiktok-bio-attempt2-20261126.png" });
} catch (e) {
  console.log("ERROR:", e.message);
  for (const h of hits) console.log(h.status, h.url, "\n   body:", h.body);
  process.exitCode = 1;
} finally { await page.close(); await b.close(); }
