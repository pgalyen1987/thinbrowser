// Read every published pin's stats on pinterest.com/phuzzlesapp.
//
// PINS ARE DISCOVERED LIVE, never listed here. Until 2026-11-22 this file carried a hardcoded
// array of 7 pin ids written on 2026-11-11, so it silently stopped counting the two pins published
// after that (the Christmas pin 1136033074796235428 on 11-12 and the surprise-trip pin
// 1136033074796280871 on 11-13). The run LOOKED complete and under-reported the account by two
// pins -- a baked list reads exactly like a full measurement. Boards come off the profile, pin ids
// off each board, so a pin published tomorrow is counted tomorrow.
import { chromium } from 'playwright';

const USER = 'phuzzlesapp';
const SKIP = /^_|^pins$|^following$|^followers$/;   // profile tabs (_created, pins), not boards

const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const pg = ctx.pages()[0] || await ctx.newPage();

// The BOARDS live at /_saved/, not at the bare profile: the profile renders a pin grid and
// yielded 0 board links when this was first written.
await pg.goto(`https://www.pinterest.com/${USER}/_saved/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await pg.waitForTimeout(8000);
const boards = await pg.evaluate((u) => [...new Set(
  [...document.querySelectorAll(`a[href^="/${u}/"]`)]
    .map(a => a.getAttribute('href').split('/').filter(Boolean)[1])
    .filter(Boolean))], USER);
const real = boards.filter(b => !SKIP.test(b));
console.log(`boards discovered: ${real.length} -> ${real.join(', ')}`);
if (!real.length) { console.log('NO BOARDS FOUND - session may be signed out; this is not "no pins".'); await ctx.close(); process.exit(1); }

const seen = new Map();
for (const slug of real) {
  await pg.goto(`https://www.pinterest.com/${USER}/${slug}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await pg.waitForTimeout(7000);
  const ids = await pg.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="/pin/"]')]
    .map(a => a.getAttribute('href').match(/\d+/)?.[0]).filter(Boolean))]);
  for (const id of ids) if (!seen.has(id)) seen.set(id, slug);
  console.log(`  ${slug}: ${ids.length} pin link(s)`);
}
console.log(`\n${seen.size} unique pins discovered\n`);

let withStats = 0, total = 0;
for (const [id, slug] of seen) {
  try {
    await pg.goto('https://www.pinterest.com/pin/' + id + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await pg.waitForTimeout(5000);
    const lines = await pg.evaluate(() => document.body.innerText.split('\n').map(s=>s.trim()).filter(Boolean));
    const i = lines.findIndex(l => /^impressions$/i.test(l));
    // The number sits immediately BEFORE the "Impressions" label in the rendered stats row.
    const n = i > 0 ? (lines.slice(Math.max(0,i-3), i).reverse().find(x => /^[\d,]+$/.test(x)) || null) : null;
    if (i >= 0) { withStats++; if (n) total += Number(n.replace(/,/g,'')); }
    console.log(`  ${id}  [${slug}]  impressions=${i>=0 ? (n ?? '?') : 'NO STATS BLOCK'}`);
  } catch (e) { console.log(`  ${id}  ERR ${(e.message||'').slice(0,70)}`); }
}
console.log(`\n${withStats} of ${seen.size} pins reported a stats block; impressions summed = ${total}`);
console.log('A pin with no stats block is not a zero - Pinterest hides the row on some pins.');
await ctx.close();
process.exit(0);
