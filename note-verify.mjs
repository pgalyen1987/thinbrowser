import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 430, height: 820 }, deviceScaleFactor: 2 });
await p.goto('file:///home/me/PhuzzlesAppWebsite/index.html');
await p.waitForTimeout(3000);
// reveal the note the way a solve does, so we see it in real context
await p.evaluate(() => {
  const st = document.querySelector('.stage'); if (st) st.classList.add('open');
  const m = document.querySelector('.note .msg');
  if (m) { m.style.visibility = 'visible'; m.textContent = "This one lives on an island off the coast of Maine. Your turn to send one."; }
});
await p.waitForTimeout(900);
const el = await p.$('.note');
if (el) { await el.screenshot({ path: '/tmp/claude-1000/-home-me/8320ef49-3c24-4b11-a089-67586866f146/scratchpad/note-after.png' }); console.log('captured .note'); }
else { await p.screenshot({ path: '/tmp/claude-1000/-home-me/8320ef49-3c24-4b11-a089-67586866f146/scratchpad/note-after.png' }); console.log('captured page (no .note el)'); }
await b.close(); process.exit(0);
