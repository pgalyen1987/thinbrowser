import { chromium } from 'playwright';
const slug = process.env.BOARD_SLUG;
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
try {
  await p.goto(`https://www.pinterest.com/phuzzlesapp/${slug}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(7000);
  console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('button,[role="button"]')]
    .map(e => ({ tid: e.getAttribute('data-test-id'), al: e.getAttribute('aria-label'), txt:(e.innerText||'').trim().slice(0,24) }))
    .filter(x => x.tid || x.al || x.txt)), null, 1));
  await p.screenshot({ path: '/tmp/board-page.png' });
} catch (e) { console.log('ERR', e.message.slice(0,200)); }
finally { await ctx.close(); }
