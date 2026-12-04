import { chromium } from 'playwright';
const ID='1Ad9XdJAWfM';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto('https://studio.youtube.com/channel/UCMk7VM-FmjZvkOMQRNjLrSQ/videos/short', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(9000);
const rows = await p.evaluate(() => {
  const t = document.body.innerText.replace(/\s+/g,' ');
  const i = t.indexOf('Visibility');
  return t.slice(i, i+420);
});
console.log('studio row:', rows);
await p.close();
const r = await fetch(`https://www.youtube.com/oembed?url=https://youtube.com/shorts/${ID}&format=json`);
console.log('public oembed:', r.status, r.status===200 ? JSON.stringify(await r.json()).slice(0,160) : '(not public yet)');
await b.close();
