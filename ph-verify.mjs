import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const ctx = b.contexts()[0];
const p = await ctx.newPage();
await p.goto('https://www.producthunt.com/products/phuzzles', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(4000);
const d = await p.evaluate(() => {
  const txt = document.body.innerText;
  const imgs = [...document.querySelectorAll('img')].map(i=>i.src).filter(s=>s.includes('ph-files'));
  return { title: document.title, hasAndroidOnly: /Made for Android/i.test(txt),
           tagline: (txt.match(/Send a photo that arrives scrambled[^\n]*/)||[''])[0],
           mentionsPhuzzlesBang: /Phuzzles!/.test(txt),
           galleryImgs: [...new Set(imgs.map(s=>s.split('/').pop().split('?')[0].slice(0,12)))] };
});
console.log(JSON.stringify(d,null,1));
await p.close();
await b.close();
