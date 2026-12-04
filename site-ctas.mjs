import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await p.goto(process.argv[2], { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(() => {
  const out = [];
  document.querySelectorAll('a,button,img,canvas,h1,h2').forEach(e => {
    const r = e.getBoundingClientRect();
    const y = Math.round(r.top + scrollY);
    const t = (e.innerText || e.alt || e.getAttribute('href') || '').replace(/\n/g,' ').trim().slice(0,70);
    out.push(`${y}\t${e.tagName}\t${t}\t${e.tagName==='A'?(e.getAttribute('href')||'').slice(0,60):''}`);
  });
  return { h: document.documentElement.scrollHeight, items: out };
}), null, 1));
await b.close();
