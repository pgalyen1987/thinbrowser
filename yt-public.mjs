import { chromium } from 'playwright';
const ID='1Ad9XdJAWfM';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto(`https://studio.youtube.com/video/${ID}/edit`, { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(9000);

// open the visibility dropdown
const opened = await p.evaluate(() => {
  const el = document.querySelector('ytcp-video-visibility-select, #visibility-container, ytcp-form-select#privacy');
  if (!el) return false;
  const trigger = el.querySelector('ytcp-text-dropdown-trigger, tp-yt-paper-button, #trigger') || el;
  trigger.click(); return true;
});
console.log('dropdown opened:', opened);
await p.waitForTimeout(3000);

const picked = await p.evaluate(() => {
  const radios = [...document.querySelectorAll('tp-yt-paper-radio-button, ytcp-video-visibility-radio')];
  const pub = radios.find(r => /(^|\s)public(\s|$)/i.test(r.innerText || ''));
  if (pub) { pub.click(); return 'radio'; }
  const items = [...document.querySelectorAll('tp-yt-paper-item, ytcp-ve')];
  const it = items.find(i => /^public$/i.test((i.innerText||'').trim()));
  if (it) { it.click(); return 'item'; }
  return null;
});
console.log('picked public via:', picked);
await p.waitForTimeout(2500);

const saved = await p.evaluate(() => {
  const btn = [...document.querySelectorAll('ytcp-button, button')]
    .find(b => /^(save|done|publish)$/i.test((b.innerText||'').trim()) && !b.hasAttribute('disabled'));
  if (btn) { btn.click(); return (btn.innerText||'').trim(); }
  return null;
});
console.log('clicked:', saved);
await p.waitForTimeout(9000);
console.log('page now:', (await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,140))));
await p.close(); await b.close();
