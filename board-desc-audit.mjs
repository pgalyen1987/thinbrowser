import { chromium } from 'playwright';
const slugs = ['reveal-ideas','photo-puzzle-ideas','pregnancy-announcement-ideas','new-puppy-and-new-pet-reveals'];
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
try {
  for (const s of slugs) {
    await p.goto(`https://www.pinterest.com/phuzzlesapp/${s}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(5000);
    const info = await p.evaluate(() => ({
      meta: document.querySelector('meta[name="description"]')?.content || '(none)',
      text: document.body.innerText.replace(/\n+/g, ' | ').slice(0, 300),
    }));
    console.log('===', s, '\n  META:', info.meta, '\n  TEXT:', info.text, '\n');
  }
} catch (e) { console.log('ERR', e.message.slice(0, 300)); }
finally { await ctx.close(); }
