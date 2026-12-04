import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const pg = ctx.pages()[0] || await ctx.newPage();
try {
  await pg.goto('https://www.producthunt.com/search?q=phuzzles', { waitUntil: 'domcontentloaded', timeout: 50000 });
  await pg.waitForTimeout(7000);
  console.log('landed:', pg.url());
  console.log('title :', (await pg.title()).slice(0,90));
  const t = await pg.evaluate(() => document.body.innerText);
  console.log('logged in?', /my products|submit|account/i.test(t) && !/sign in to continue/i.test(t));
  const hit = /phuzzles/i.test(t);
  console.log('any "phuzzles" result on PH search page?', hit);
  const lines = t.split('\n').map(s=>s.trim()).filter(l=>/phuzzle|no results|couldn.t find|sign in|log in/i.test(l)).slice(0,8);
  lines.forEach(l=>console.log('   *', l.slice(0,100)));
} catch(e){ console.log('ERR', (e.message||'').slice(0,120)); }
await ctx.close(); process.exit(0);
