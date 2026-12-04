import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto('https://www.tiktok.com/tiktokstudio/content?tab=post', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(9000);
const rows = await p.evaluate(() => {
  const t = document.body.innerText.replace(/[ \t]+/g,' ');
  const lines = t.split('\n').map(s=>s.trim()).filter(Boolean);
  // find rows whose privacy reads "Only me"
  const out = [];
  lines.forEach((l,i) => { if (/^Only me$/i.test(l)) out.push(lines.slice(Math.max(0,i-6), i+4).join(' | ').slice(0,220)); });
  return out;
});
console.log('rows marked "Only me":', rows.length);
rows.forEach(r => console.log('  -', r));
await p.close(); await b.close();
