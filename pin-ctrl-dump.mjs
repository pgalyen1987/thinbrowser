import { chromium } from 'playwright';
const id = process.env.PIN_ID;
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
try {
  await p.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  await p.mouse.move(700, 500); await p.waitForTimeout(1500);
  console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('button,[role="button"],svg[aria-label]')]
    .map((e,i) => ({ i, tag:e.tagName, tid: e.getAttribute('data-test-id'), al: e.getAttribute('aria-label'), txt:(e.innerText||'').trim().slice(0,20) })))));
} catch (e) { console.log('ERR', e.message.slice(0,200)); }
finally { await ctx.close(); }
