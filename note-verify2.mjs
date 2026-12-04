import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 430, height: 860 }, deviceScaleFactor: 2 });
await p.goto('http://127.0.0.1:8977/index.html', { waitUntil: 'networkidle' });
await p.waitForTimeout(2500);
await p.evaluate(() => {
  const st = document.querySelector('.stage'); if (st) st.classList.add('open');
  const m = document.querySelector('.note .msg');
  if (m) { m.style.visibility = 'visible'; m.textContent = "This one lives on an island off the coast of Maine. Your turn to send one."; }
});
await p.waitForTimeout(1200);
const fam = await p.evaluate(() => { const m=document.querySelector('.note .msg'); return m?getComputedStyle(m).fontFamily:'none'; });
console.log('computed font-family:', fam);
const st = await p.$('.stage') || await p.$('.note');
await st.screenshot({ path: '/tmp/claude-1000/-home-me/8320ef49-3c24-4b11-a089-67586866f146/scratchpad/note-after2.png' });
console.log('captured');
await b.close(); process.exit(0);
