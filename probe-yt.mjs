import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto('https://studio.youtube.com/', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(6000);
console.log('yt url:', p.url());
const m = p.url().match(/channel\/(UC[\w-]+)/);
console.log('channel:', m ? m[1] : 'none', '| want UCMk7VM-FmjZvkOMQRNjLrSQ (@RebelStudiosSoftware)');
await p.close(); await b.close();
