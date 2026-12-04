import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const pg = ctx.pages()[0] || await ctx.newPage();
const tries = [
  'https://www.pinterest.com/business/hub/',
  'https://www.pinterest.com/pin/1136033074796175937/',
];
for (const url of tries) {
  try {
    await pg.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await pg.waitForTimeout(8000);
    const txt = await pg.evaluate(() => document.body.innerText);
    console.log('\n===== ' + url);
    console.log('  landed:', pg.url());
    const hits = txt.split('\n').map(s=>s.trim()).filter(l =>
      /impression|outbound|click|save|engagement|analytic|view|stat/i.test(l) && l.length < 120);
    console.log('  metric-ish lines:', hits.length);
    for (const h of hits.slice(0,25)) console.log('    * ' + h);
  } catch (e) { console.log('ERR on', url, (e.message||'').slice(0,100)); }
}
await ctx.close();
process.exit(0);
