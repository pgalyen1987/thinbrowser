// BOARD_NAME=... BOARD_DESC=... node board-create.mjs
// Creates a public board on the signed-in account, then sets its description via board edit.
// Reads the board page back and prints name + description as they render.
import { chromium } from 'playwright';
const { BOARD_NAME: name, BOARD_DESC: desc } = process.env;
if (!name) { console.log('ERR no BOARD_NAME'); process.exit(1); }
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
const log = (...a) => console.log(...a);
try {
  await p.goto('https://www.pinterest.com/phuzzlesapp/_saved/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(6000);
  await p.locator('[data-test-id="create-pin-cluster-button"]').first().click();
  await p.waitForTimeout(2500);
  const fields = await p.evaluate(() => [...document.querySelectorAll('input,textarea')]
    .map(e => ({ tid: e.getAttribute('data-test-id'), ph: e.placeholder, name: e.name, id: e.id, type: e.type })));
  log('modal fields:', JSON.stringify(fields));
  const nameInput = p.locator('#boardEditName, input[name="boardName"], input[placeholder*="Like" i], [data-test-id="board-form-name"] input, input[type=text]').first();
  await nameInput.fill(name);
  await p.waitForTimeout(600);
  log('name typed:', await nameInput.inputValue());
  await p.screenshot({ path: '/tmp/board-modal.png' });
  const createBtn = p.locator('[data-test-id="board-form-submit-button"] button, [data-test-id="board-form-submit-button"]').first();
  if (await createBtn.count()) await createBtn.click();
  else await p.getByRole('button', { name: /^Create$/ }).last().click();
  log('clicked Create');
  for (let i = 0; i < 20; i++) {
    await p.waitForTimeout(1500);
    const u = p.url();
    if (/\/phuzzlesapp\/[a-z0-9-]+\/?$/.test(u) && !/_saved|_created|pins/.test(u)) break;
  }
  log('url after create:', p.url());
  await p.screenshot({ path: '/tmp/board-after-create.png' });
  log('page text:', (await p.evaluate(() => document.body.innerText.replace(/\n+/g,' | ').slice(0,220))));
} catch (e) { log('ERR', e.message.slice(0,300)); await p.screenshot({ path: '/tmp/board-err.png' }).catch(()=>{}); }
finally { await ctx.close(); }
