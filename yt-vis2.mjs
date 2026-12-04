import { chromium } from 'playwright';
const ID='1Ad9XdJAWfM';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
// Studio's visibility lives in a custom element, not plain text
await p.goto('https://studio.youtube.com/channel/UCMk7VM-FmjZvkOMQRNjLrSQ/videos/short', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(11000);
const row = await p.evaluate(() => {
  const r = document.querySelector('ytcp-video-row');
  if (!r) return { found:false };
  const cell = (name) => { const e = r.querySelector(`#${name}`); return e ? e.innerText.replace(/\s+/g,' ').trim().slice(0,70) : null; };
  return { found:true, visibility: cell('visibility'), status: cell('status'),
           title: (r.querySelector('#video-title')||{}).innerText?.slice(0,60),
           text: r.innerText.replace(/\s+/g,' ').slice(0,200) };
});
console.log('studio row:', JSON.stringify(row));
const w = await p.context().newPage();
await w.goto(`https://www.youtube.com/watch?v=${ID}`, { waitUntil:'domcontentloaded', timeout:60000 });
await w.waitForTimeout(6000);
console.log('watch page says:', JSON.stringify((await w.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,160)))));
await w.close(); await p.close(); await b.close();
