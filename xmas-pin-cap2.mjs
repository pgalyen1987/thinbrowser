import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 450, height: 675 }, deviceScaleFactor: 1 });
await p.goto('https://phuzzles.app/christmas-gift-reveal-puzzle', { waitUntil: 'load', timeout: 45000 });
await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/xmas-full.png', fullPage: true });
const secs = await p.evaluate(() => [...document.querySelectorAll('section, .board, .demo, figure, img')].map(e => ({ t: e.tagName, c: e.className?.toString().slice(0,30), top: Math.round(e.getBoundingClientRect().top + scrollY), h: Math.round(e.getBoundingClientRect().height) })));
console.log(JSON.stringify(secs, null, 0));
await b.close();
