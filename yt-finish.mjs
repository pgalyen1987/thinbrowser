import { chromium } from 'playwright';
const ID='1Ad9XdJAWfM';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto(`https://studio.youtube.com/video/${ID}/edit`, { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(8000);

const clickText = async (re, label) => {
  const r = await p.evaluate((src) => {
    const rx = new RegExp(src, 'i');
    const els = [...document.querySelectorAll('ytcp-button, button, tp-yt-paper-button, a')];
    const el = els.find(e => rx.test((e.innerText||'').trim()) && e.offsetParent !== null && !e.hasAttribute('disabled'));
    if (!el) return null;
    el.click(); return (el.innerText||'').trim().slice(0,30);
  }, re.source);
  console.log(`  ${label}:`, r || 'NOT FOUND');
  await p.waitForTimeout(4000);
  return r;
};

await clickText(/^edit draft$/, 'edit draft');
// walk Details -> Video elements -> Checks -> Visibility
for (let i = 0; i < 3; i++) await clickText(/^next$/, `next ${i+1}`);

const pub = await p.evaluate(() => {
  const radios = [...document.querySelectorAll('tp-yt-paper-radio-button')];
  const r = radios.find(x => /^public/i.test((x.innerText||'').trim()));
  if (r) { r.click(); return (r.innerText||'').trim().slice(0,40); }
  return null;
});
console.log('  public radio:', pub || 'NOT FOUND');
await p.waitForTimeout(3000);
await clickText(/^(publish|save|done)$/, 'publish');
await p.waitForTimeout(10000);
console.log('page now:', (await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,160))));
await p.close(); await b.close();
