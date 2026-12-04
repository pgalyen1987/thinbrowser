import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto('https://studio.youtube.com/channel/UCMk7VM-FmjZvkOMQRNjLrSQ', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(7000);
console.log('landed:', p.url());
console.log('reachable:', p.url().includes('UCMk7VM-FmjZvkOMQRNjLrSQ') ? 'YES - studio channel is accessible from this account'
                                                                        : 'NO - redirected away');
const who = await p.evaluate(() => {
  const m = document.documentElement.innerHTML.match(/"email":"([^"]+)"/); return m ? m[1] : null;
});
console.log('signed-in google account:', who || '(not exposed)');
await p.close(); await b.close();
