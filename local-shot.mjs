import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
for (const [w,h,tag] of [[390,844,'390'],[1280,900,'1280']]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await p.goto('http://127.0.0.1:8099/new-puppy-puzzle.html', { waitUntil: 'load', timeout: 30000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `/tmp/local-${tag}.png` });
  const info = await p.evaluate((vh) => {
    const a = document.querySelector('.try a'); const r = a.getBoundingClientRect();
    return { linkTop: Math.round(r.top), linkH: Math.round(r.height), inFirstScreen: r.bottom < vh, pageH: document.documentElement.scrollHeight };
  }, h);
  console.log(tag, JSON.stringify(info));
  await p.close();
}
await b.close();
