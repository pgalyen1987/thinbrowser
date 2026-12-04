import { chromium } from 'playwright';
const DIR = '/home/me/agent-browser/phz-ph';
const F = [
 { out:'ph-1-mechanic.png', eyebrow:'How it works',
   head:"They can't see the photo until they solve it.",
   sub:"You pick the photo and how many pieces. It lands in their chat as a scrambled grid.",
   imgs:['scrambled.png'] },
 { out:'ph-2-note.png', eyebrow:'The note',
   head:'The note unlocks when the last piece goes in.',
   sub:'Write something underneath the picture. It stays folded away until they finish it.',
   imgs:['solved.png'] },
 { out:'ph-3-nothing.png', eyebrow:'Nothing to install',
   head:'They solve it in their browser.',
   sub:'Send the link in any chat. Whoever opens it plays straight away — no app on their end, no account, no sign-up.',
   imgs:['scrambled.png','solved.png'], layout:'stack' },
];
const b = await chromium.launch({ headless:true, args:['--no-sandbox'] });
const ctx = await b.newContext({ viewport:{width:1270,height:760}, deviceScaleFactor:2 });
const p = await ctx.newPage();
for (const f of F) {
  await p.goto('file://' + DIR + '/frame.html', { waitUntil:'load' });
  await p.evaluate(async () => { await document.fonts.ready; });
  await p.evaluate(f => {
    document.getElementById('eyebrow').textContent = f.eyebrow;
    document.getElementById('head').textContent = f.head;
    document.getElementById('sub').textContent = f.sub;
    document.body.className = f.layout || 'side';
    const v = document.getElementById('vis');
    v.className = 'vis';
    v.innerHTML = f.imgs.map(s=>`<img src="${s}">`).join('<span class="arrow">&#8594;</span>');
  }, f);
  await p.waitForFunction(() => [...document.images].every(i=>i.complete && i.naturalWidth>0));
  await p.waitForTimeout(500);
  // measure: nothing may overflow the 1270x760 frame
  const m = await p.evaluate(() => {
    const r = e => { const b=e.getBoundingClientRect(); return {t:Math.round(b.top),b:Math.round(b.bottom),l:Math.round(b.left),r:Math.round(b.right)}; };
    return { vis:r(document.getElementById('vis')), head:r(document.getElementById('head')),
             sub:r(document.getElementById('sub')),
             font:getComputedStyle(document.getElementById('head')).fontFamily,
             scrollH:document.body.scrollHeight, scrollW:document.body.scrollWidth };
  });
  const bad = [];
  for (const k of ['vis','head','sub']) {
    const x=m[k];
    if (x.t<0||x.b>760||x.l<0||x.r>1270) bad.push(`${k} out of frame ${JSON.stringify(x)}`);
  }
  if (!/Archivo/.test(m.font)) bad.push('Archivo did NOT load: '+m.font);
  console.log(f.out, JSON.stringify(m));
  if (bad.length) throw new Error(f.out+' -> '+bad.join(' | '));
  await p.screenshot({ path: `${DIR}/${f.out}` });
}
await b.close();
console.log('ok');
