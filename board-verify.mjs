import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
for (const slug of process.argv.slice(2)) {
  await p.goto(`https://www.pinterest.com/phuzzlesapp/${slug}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  console.log(slug, JSON.stringify(await p.evaluate(() => ({
    head: document.body.innerText.replace(/\n+/g,' | ').slice(0, 330),
    pins: [...new Set([...document.querySelectorAll('a[href^="/pin/"]')].map(a=>a.getAttribute('href').match(/\d+/)?.[0]))].slice(0,10),
  })), null, 1));
}
await ctx.close();
