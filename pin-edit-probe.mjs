import { chromium } from 'playwright';
const id = process.env.PIN_ID;
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
try {
  await p.goto(`https://www.pinterest.com/pin/${id}/edit/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(7000);
  console.log('EDIT URL:', p.url());
  console.log('fields:', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('input,textarea')]
    .map(e => ({ id: e.id, name: e.name, ph: e.placeholder, val:(e.value||'').slice(0,30) })))));
  console.log('board btn:', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('button,[role="button"]')]
    .map(e => ({ tid: e.getAttribute('data-test-id'), al: e.getAttribute('aria-label'), txt:(e.innerText||'').trim().slice(0,26) }))
    .filter(x => (x.tid||'').match(/board|save|submit/i) || (x.txt||'').match(/Reveal|Save|Done/i)))));
  await p.screenshot({ path: `/tmp/pin-edit-url-${id}.png` });
} catch (e) { console.log('ERR', e.message.slice(0,200)); }
finally { await ctx.close(); }
