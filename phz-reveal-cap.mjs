import { chromium } from 'playwright';
// A 2:3 Pinterest asset of the live homepage demo AFTER it is solved: the photo whole, and the
// message that was folded under it. Width is taken from the demo's own box so nothing is cropped;
// the device scale factor is then whatever lands that box on exactly 1000x1500.
const VW = 500, VH = 1000;
const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const probe = async (dsf, clip, out) => {
  const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: dsf });
  const p = await ctx.newPage();
  await p.goto('https://phuzzles.app/', { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(3500);
  await p.locator('#board .tile').first().waitFor({ timeout: 20000 });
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
  await p.waitForTimeout(2500);
  const geo = await p.evaluate(() => {
    const r = s => { const k = document.querySelector(s).getBoundingClientRect(); return { x: k.left, y: k.top, w: k.width, h: k.height }; };
    return { demo: r('figure.demo'), bg: getComputedStyle(document.body).backgroundColor, solved: document.querySelector('#board').classList.contains('solved'),
             open: document.querySelector('#stage').classList.contains('open'),
             msg: document.querySelector('#msg').innerText.trim(),
             swaps: document.querySelector('#count').innerText.trim() };
  });
  console.log(JSON.stringify(geo));
  if (!geo.solved || !geo.open) throw new Error('not solved/open - refusing to capture');
  if (out) await p.locator('figure.demo').screenshot({ path: out });
  await ctx.close();
  return geo;
};
// Pass 1: measure. Pass 2: capture with the clip and dsf that give exactly 1000x1500.
const g = await probe(1, null, null);
// The demo's own box is 1:1.42, wider than a 2:3 pin, so ANY 2:3 crop of it cuts text off an edge
// (measured: the first attempt clipped the top bar and the store badges). Capture the element whole
// instead and set it on the page's own ground colour.
const SCALE = 2;
console.log('demo', JSON.stringify(g.demo), 'bg', g.bg, '=> element shot', Math.round(g.demo.w*SCALE)+'x'+Math.round(g.demo.h*SCALE));
await probe(SCALE, null, '/tmp/phz-reveal/demo.png');
await b.close();
