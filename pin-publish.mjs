import { chromium } from 'playwright';
const { PIN_FILE: file, PIN_TITLE: title, PIN_DESC: desc, PIN_LINK: link } = process.env;
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
const log = (...a) => console.log(...a);
const killOverlays = async (tag) => {
  for (let i = 0; i < 6; i++) {
    const n = await p.evaluate(() => {
      let killed = 0;
      const dlg = document.querySelector('[role="dialog"], [data-test-id="education-modal"]');
      if (dlg) {
        const x = dlg.querySelector('[aria-label="close" i], [aria-label*="Close" i], button svg[aria-label*="close" i]');
        if (x) { (x.closest('button') || x).click(); killed++; }
      }
      return killed;
    });
    if (!n) { await p.keyboard.press('Escape').catch(()=>{}); }
    await p.waitForTimeout(700);
    const still = await p.locator('[role="dialog"]').count();
    if (!still) { log(`  overlays clear (${tag}, ${i} passes)`); return true; }
  }
  log(`  WARNING overlay still present (${tag})`);
  return false;
};
try {
  await p.goto('https://www.pinterest.com/pin-builder/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(5000);
  await killOverlays('load');
  await p.locator('input[type=file]').first().setInputFiles(file);
  log('uploaded', file.split('/').pop());
  let ready = false;
  for (let i = 0; i < 30; i++) {
    await p.waitForTimeout(2500);
    const st = await p.evaluate(() => ({ vid: !!document.querySelector('video'), proc: /processing|uploading/i.test(document.body.innerText) }));
    if (st.vid && !st.proc) { ready = true; break; }
  }
  log('media ready:', ready);
  await killOverlays('post-upload');
  await p.locator('textarea[placeholder="Add your title"]').first().fill(title);
  log('title set:', title);
  const cands = await p.evaluate(() => [...document.querySelectorAll('div[contenteditable="true"]')]
    .map((e, i) => ({ i, tid: e.getAttribute('data-test-id'), al: e.getAttribute('aria-label'), ph: e.getAttribute('data-placeholder'), txt: (e.innerText||'').slice(0,30) })));
  log('contenteditable candidates:', JSON.stringify(cands));
  const de = p.locator('div[contenteditable="true"]').first();
  await de.scrollIntoViewIfNeeded().catch(()=>{});
  for (const how of ['insertText', 'type']) {
    await de.click({ force: true }).catch(()=>{});
    await p.waitForTimeout(400);
    if (how === 'insertText') await p.keyboard.insertText(desc);
    else await p.keyboard.type(desc, { delay: 8 });
    await p.waitForTimeout(800);
    const got = await p.evaluate(() => document.querySelector('div[contenteditable="true"]')?.innerText?.trim() || '');
    log(`  desc via ${how}: ${got.length} chars`);
    if (got.length > 30) break;
  }
  await p.locator('textarea[placeholder="Add a destination link"]').first().fill(link);
  log('link set');
  // Optional board selection. Without PIN_BOARD this is skipped and the builder's default
  // board is used, which is exactly how the four pins of 2026-11-11 were published.
  // NOTE: this branch is UNEXERCISED as of 2026-11-11 21:28 - verify the board on readback.
  if (process.env.PIN_BOARD) {
    await p.locator('[data-test-id="board-dropdown-select-button"]').first().click({ force: true });
    await p.waitForTimeout(2000);
    await p.getByText(process.env.PIN_BOARD, { exact: true }).first().click({ force: true });
    await p.waitForTimeout(1200);
    log('board picked:', process.env.PIN_BOARD);
  }
  await p.waitForTimeout(1200);
  const check = await p.evaluate(() => ({
    title: document.querySelector('textarea[placeholder="Add your title"]')?.value,
    desc: document.querySelector('div[contenteditable="true"]')?.innerText?.trim(),
    link: document.querySelector('textarea[placeholder="Add a destination link"]')?.value,
    board: document.querySelector('[data-test-id="board-dropdown-select-button"]')?.innerText?.trim(),
  }));
  log('FORM READBACK:', JSON.stringify(check, null, 1));
  if (!check.title || !check.desc || !check.link) throw new Error('form incomplete, not publishing');
  await p.screenshot({ path: '/tmp/pin-before.png', fullPage: false });
  await p.locator('[data-test-id="board-dropdown-save-button"]').first().click();
  log('clicked Publish');
  let outcome = null;
  for (let i = 0; i < 30; i++) {
    await p.waitForTimeout(2000);
    const r = await p.evaluate(() => ({
      t: document.body.innerText.replace(/\n+/g, ' | ').slice(0, 300),
      pin: [...document.querySelectorAll('a[href^="/pin/"]')].map(x => x.getAttribute('href'))[0] || null,
    }));
    if (r.pin || /published|your pin|saved to/i.test(r.t)) { outcome = r; break; }
    if (/went wrong|try again|is required|error/i.test(r.t)) { outcome = { error: r.t }; break; }
  }
  log('OUTCOME:', JSON.stringify(outcome));
  await p.screenshot({ path: '/tmp/pin-after.png' });
} catch (e) { log('ERR', e.message.slice(0, 300)); await p.screenshot({ path: '/tmp/pin-err.png' }).catch(()=>{}); }
finally { await ctx.close(); }
