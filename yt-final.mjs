import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto('https://www.youtube.com/watch?v=1Ad9XdJAWfM', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(7000);
const t = await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,180));
console.log('watch page:', t);
console.log('VERDICT:', /Private/.test(t) ? 'STILL PRIVATE' : 'not marked private');
await p.close(); await b.close();
