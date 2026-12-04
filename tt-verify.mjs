import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto('https://www.tiktok.com/tiktokstudio/content?tab=post', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(9000);
const rows = await p.evaluate(() => {
  const txt = document.body.innerText;
  // each post row carries its caption and a created-on date
  const m = txt.match(/\d{2}:\d{2}[\s\S]{0,220}/g) || [];
  return m.slice(0,4).map(s => s.replace(/\s+/g,' ').trim().slice(0,190));
});
console.log(JSON.stringify(rows, null, 1));
await p.close(); await b.close();
