import { chromium } from 'playwright';
// Capture the LIVE homepage demo element tightly, in both states, as source art for the
// Product Hunt landscape gallery. Nothing is mocked up: these are real renders of the site.
const OUT = '/home/me/agent-browser/phz-ph';
const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 500, height: 1000 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto('https://phuzzles.app/', { waitUntil: 'load', timeout: 60000 });
await p.waitForTimeout(3500);
await p.locator('#board .tile').first().waitFor({ timeout: 20000 });

const geo0 = await p.evaluate(() => ({
  w: document.querySelector('figure.demo').getBoundingClientRect().width,
  h: document.querySelector('figure.demo').getBoundingClientRect().height,
  bg: getComputedStyle(document.body).backgroundColor,
}));
await p.locator('figure.demo').screenshot({ path: `${OUT}/scrambled.png` });

const readOrder = () => p.evaluate(() => {
  const ts = [...document.querySelectorAll('#board .tile')];
  const n = Math.round(Math.sqrt(ts.length));
  const raw = ts.map(t => { const bp = getComputedStyle(t).backgroundPosition.split(' '); return { x: parseFloat(bp[0]), y: parseFloat(bp[1]) }; });
  const xs = [...new Set(raw.map(r => r.x))].sort((a, c) => a - c);
  const ys = [...new Set(raw.map(r => r.y))].sort((a, c) => a - c);
  return { n, order: raw.map(r => ys.indexOf(r.y) * n + xs.indexOf(r.x)) };
});
let { order } = await readOrder();
const tiles = p.locator('#board .tile');
for (let c = 0; c < order.length; c++) {
  if (order[c] === c) continue;
  const src = order.indexOf(c);
  await tiles.nth(c).click({ force: true }); await p.waitForTimeout(140);
  await tiles.nth(src).click({ force: true }); await p.waitForTimeout(260);
  [order[c], order[src]] = [order[src], order[c]];
}
await p.waitForTimeout(2600);
const g = await p.evaluate(() => ({
  solved: document.querySelector('#board').classList.contains('solved'),
  open: document.querySelector('#stage').classList.contains('open'),
  msg: document.querySelector('#msg').innerText.trim(),
  bg: getComputedStyle(document.body).backgroundColor,
  w: document.querySelector('figure.demo').getBoundingClientRect().width,
  h: document.querySelector('figure.demo').getBoundingClientRect().height,
}));
if (!g.solved || !g.open) throw new Error('not solved/open - refusing to capture');
await p.locator('figure.demo').screenshot({ path: `${OUT}/solved.png` });
console.log(JSON.stringify({ scrambled: geo0, solved: g }, null, 1));
await b.close();
