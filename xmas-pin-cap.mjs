import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 450, height: 675 }, deviceScaleFactor: 2.2222 });
await p.goto('https://phuzzles.app/christmas-gift-reveal-puzzle', { waitUntil: 'load', timeout: 45000 });
await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/xmas-pin-raw.png' });
console.log(await p.evaluate(() => ({ h1: document.querySelector('h1')?.innerText, pageH: document.documentElement.scrollHeight })));
await b.close();
