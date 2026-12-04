import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
try {
  await p.goto('https://www.pinterest.com/phuzzlesapp/_saved/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  const out = await p.evaluate(() => ({
    signedInHint: document.body.innerText.replace(/\n+/g,' | ').slice(0, 300),
    boardLinks: [...new Set([...document.querySelectorAll('a[href^="/phuzzlesapp/"]')].map(a=>a.getAttribute('href')))],
    url: location.href,
  }));
  console.log(JSON.stringify(out, null, 1));
} catch (e) { console.log('ERR', e.message.slice(0,200)); }
finally { await ctx.close(); }
