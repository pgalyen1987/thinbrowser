// Read every pin on every board: title, description (via meta), destination, alt text.
import { chromium } from 'playwright';
const slugs = ['reveal-ideas','photo-puzzle-ideas','pregnancy-announcement-ideas','new-puppy-and-new-pet-reveals'];
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
const ids = new Map();
try {
  for (const s of slugs) {
    await p.goto(`https://www.pinterest.com/phuzzlesapp/${s}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(5000);
    const found = await p.evaluate(() => [...document.querySelectorAll('a[href^="/pin/"]')]
      .map(a => (a.getAttribute('href').match(/\/pin\/(\d+)/) || [])[1]).filter(Boolean)
      .filter((v,i,x) => x.indexOf(v) === i));
    found.forEach(id => { if (!ids.has(id)) ids.set(id, s); });
    console.log('BOARD', s, '->', JSON.stringify(found));
  }
  for (const [id, board] of ids) {
    await p.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(6000);
    const info = await p.evaluate(() => ({
      meta: document.querySelector('meta[name="description"]')?.content || '(none)',
      h1: document.querySelector('h1')?.innerText?.trim() || '(none)',
      alt: [...document.querySelectorAll('img')].map(i => i.alt).filter(a => a && a.length > 12).slice(0,2),
      dest: [...document.querySelectorAll('a[href^="http"]')].map(a => a.href).find(h => h.includes('phuzzles.app')) || null,
    }));
    console.log('\n--- PIN', id, 'on', board,
      '\n  H1  :', info.h1,
      '\n  META:', info.meta,
      '\n  ALT :', JSON.stringify(info.alt),
      '\n  DEST:', info.dest);
  }
} catch (e) { console.log('ERR', e.message.slice(0,300)); }
finally { await ctx.close(); }
