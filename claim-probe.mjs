import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
await p.goto('https://www.pinterest.com/settings/claim/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(8000);
console.log(JSON.stringify(await p.evaluate(() => ({
  url: location.href,
  text: document.body.innerText.replace(/\n+/g,' | ').slice(0, 2500),
  buttons: [...document.querySelectorAll('button,[role="button"]')].map(b=>b.innerText.replace(/\n/g,' ').trim()).filter(Boolean).slice(0,30),
})), null, 1));
await ctx.close();
