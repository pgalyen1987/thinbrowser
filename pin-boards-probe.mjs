import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
try {
  await p.goto('https://www.pinterest.com/phuzzlesapp/_saved/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(7000);
  const btns = await p.evaluate(() => [...document.querySelectorAll('button,[role="button"],a')]
    .map(e => ({ tag: e.tagName, tid: e.getAttribute('data-test-id'), al: e.getAttribute('aria-label'), txt:(e.innerText||'').trim().slice(0,28), href: e.getAttribute('href') }))
    .filter(x => (x.al||'').match(/creat|board|add|plus/i) || (x.txt||'').match(/creat|board/i) || (x.tid||'').match(/creat|board/i)));
  console.log(JSON.stringify(btns, null, 1));
  await p.screenshot({ path: '/tmp/pin-saved.png' });
} catch (e) { console.log('ERR', e.message.slice(0,200)); }
finally { await ctx.close(); }
