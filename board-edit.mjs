// BOARD_SLUG=... BOARD_DESC=... node board-edit.mjs
// Sets a board's public description, then reloads the board and reads it back.
import { chromium } from 'playwright';
const { BOARD_SLUG: slug, BOARD_DESC: desc } = process.env;
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
const log = (...a) => console.log(...a);
try {
  await p.goto(`https://www.pinterest.com/phuzzlesapp/${slug}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(6000);
  // open the board's More menu
  const more = p.locator('[aria-label="More Board options"]').first();
  await more.click({ force: true });
  await p.waitForTimeout(1800);
  const items = await p.evaluate(() => [...document.querySelectorAll('[role="menuitem"],[role="option"],button,div[tabindex]')]
    .map(e => (e.innerText||'').trim()).filter(t => t && t.length < 30).slice(0, 25));
  log('menu items:', JSON.stringify(items));
  await p.getByText(/^Edit board$|^Edit$/).first().click({ force: true }).catch(async () => {
    await p.getByRole('menuitem', { name: /edit/i }).first().click({ force: true });
  });
  await p.waitForTimeout(2500);
  const fields = await p.evaluate(() => [...document.querySelectorAll('input,textarea')]
    .map(e => ({ id: e.id, name: e.name, ph: e.placeholder, type: e.type, val: (e.value||'').slice(0,40) })));
  log('edit fields:', JSON.stringify(fields));
  const d = p.locator('#boardEditDescription, textarea[name="description"], textarea[id*="escription" i]').first();
  await d.fill(desc);
  log('desc typed chars:', (await d.inputValue()).length);
  await p.screenshot({ path: '/tmp/board-edit.png' });
  const save = p.locator('[data-test-id="board-form-submit-button"] button, [data-test-id="board-form-submit-button"]').first();
  if (await save.count()) await save.click(); else await p.getByRole('button', { name: /^(Save|Done)$/ }).last().click();
  log('clicked Save');
  await p.waitForTimeout(4000);
  await p.goto(`https://www.pinterest.com/phuzzlesapp/${slug}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(6000);
  log('READBACK:', (await p.evaluate(() => document.body.innerText.replace(/\n+/g,' | ').slice(0,420))));
} catch (e) { log('ERR', e.message.slice(0,300)); await p.screenshot({ path: '/tmp/board-edit-err.png' }).catch(()=>{}); }
finally { await ctx.close(); }
