import { chromium } from 'playwright';
const OLD = ['5f95c5af','80bd11ab','ca54bb9c'];
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const pages = b.contexts().flatMap(c => c.pages());
const p = pages.find(x => x.url().includes('/products/phuzzles/edit'));
if (!p) { console.log('edit page not open; urls:', pages.map(x=>x.url())); process.exit(1); }
await p.bringToFront();

const ids = async () => p.$$eval('[data-test^="gallery-media-"]',
  ns => ns.map(n => { const i = n.querySelector('img'); return i ? i.src.split('/').pop().slice(0,12) : null; }).filter(Boolean));
console.log('before:', await ids());

for (const old of OLD) {
  const thumb = p.locator(`[data-test^="gallery-media-"]:has(img[src*="${old}"])`).first();
  if (await thumb.count() === 0) { console.log('already gone', old); continue; }
  await thumb.scrollIntoViewIfNeeded();
  await thumb.hover();
  await p.waitForTimeout(300);
  const btn = thumb.locator('[data-test="gallery-media-remove"]');
  const box = await btn.boundingBox();
  if (!box) throw new Error('no box for remove button of ' + old);
  await p.mouse.move(box.x + box.width/2, box.y + box.height/2);
  await p.waitForTimeout(120);
  await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up();
  await p.waitForTimeout(700);
  console.log('after removing', old, '->', await ids());
}
const left = await ids();
console.log('remaining:', left);
if (left.length !== 3 || left.some(x => OLD.some(o => x.startsWith(o)))) {
  throw new Error('gallery not in expected state: ' + JSON.stringify(left));
}
await p.click('button:has-text("Save changes")');
await p.waitForTimeout(4000);
const toast = await p.$$eval('div,span', ns => ns.filter(n=>n.children.length===0 && /Updated|error|Error/i.test(n.textContent)).map(n=>n.textContent.trim()).slice(0,3));
console.log('toast:', JSON.stringify(toast));
await b.close();
