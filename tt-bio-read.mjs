import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
try {
  await page.goto("https://www.tiktok.com/@rebelstudiossoftware", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(5000);
  console.log("URL:", page.url());
  const pub = await page.evaluate(() => {
    const g = s => (document.querySelector(s)?.innerText || "").trim();
    return {
      title: document.title,
      h1: g('h1'), h2: g('h2'),
      bioEl: g('[data-e2e="user-bio"]'),
      subtitle: g('[data-e2e="user-subtitle"]'),
      followers: g('[data-e2e="followers-count"]'),
      likes: g('[data-e2e="likes-count"]'),
      link: document.querySelector('[data-e2e="user-link"]')?.innerText?.trim() || null,
      anyEditBtn: [...document.querySelectorAll('button')].map(x=>x.innerText.trim()).filter(Boolean).slice(0,15),
    };
  });
  console.log("PUBLIC PROFILE:", JSON.stringify(pub, null, 1));
  // open Edit profile
  const edit = page.locator('button:has-text("Edit profile")').first();
  if (await edit.count()) {
    await edit.click();
    await page.waitForTimeout(4000);
    const fields = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('input,textarea').forEach(e => out.push({
        tag: e.tagName, type: e.type||null, name: e.name||null,
        placeholder: e.placeholder||null, maxlength: e.getAttribute('maxlength'),
        valueLen: (e.value||"").length, value: (e.value||"").slice(0,120),
        disabled: e.disabled, readonly: e.readOnly,
      }));
      return { fields: out, modalText: (document.querySelector('[role="dialog"]')?.innerText||"").slice(0,900) };
    });
    console.log("EDIT MODAL:", JSON.stringify(fields, null, 1));
    await page.screenshot({ path: "/home/me/boss/data/tiktok-edit-profile-before-20261126.png" });
    console.log("shot: tiktok-edit-profile-before-20261126.png");
  } else {
    console.log("NO Edit profile button found (not signed in on this profile view?)");
    await page.screenshot({ path: "/home/me/boss/data/tiktok-profile-noedit-20261126.png" });
  }
} finally {
  await page.close();
  await b.close();
}
