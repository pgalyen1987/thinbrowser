import { chromium } from 'playwright';
const url = process.argv[2] || 'https://phuzzles.app/new-puppy-puzzle';
const tag = process.argv[3] || 'page';
const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0,160)); });
p.on('requestfailed', r => errs.push('FAIL ' + r.url().slice(0,120)));
const t0 = Date.now();
await p.goto(url, { waitUntil: 'load', timeout: 60000 });
const loaded = Date.now() - t0;
await p.waitForTimeout(3500);
await p.screenshot({ path: `/tmp/${tag}-390-top.png` });
console.log('load_ms', loaded);
console.log('FIRST SCREEN TEXT:\n' + await p.evaluate(() => {
  const vh = 844; const out = [];
  document.querySelectorAll('h1,h2,h3,p,a,button,li,span').forEach(e => {
    const r = e.getBoundingClientRect();
    if (r.top < vh && r.bottom > 0 && r.height > 0 && e.innerText && e.children.length === 0)
      out.push(`${Math.round(r.top)}|${e.tagName}|${e.innerText.replace(/\n/g,' ').slice(0,90)}`);
  });
  return [...new Set(out)].join('\n');
}));
console.log('\nSCROLL HEIGHT', await p.evaluate(() => document.documentElement.scrollHeight));
console.log('CANVAS/PUZZLE els', await p.evaluate(() => ({
  canvas: document.querySelectorAll('canvas').length,
  pieces: document.querySelectorAll('[class*=piece],[id*=piece],[class*=tile]').length,
  imgs: [...document.images].filter(i=>!i.complete||i.naturalWidth===0).map(i=>i.src.slice(0,100)),
})));
console.log('CONSOLE ERRORS', JSON.stringify(errs.slice(0,8)));
await b.close();
