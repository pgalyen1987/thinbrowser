// PIN_ID=... TARGET_BOARD="Board name" node pin-move.mjs
// Moves a published pin to another board via the pin's own edit dialog, then reads it back.
import { chromium } from 'playwright';
const { PIN_ID: id, TARGET_BOARD: target } = process.env;
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
const log = (...a) => console.log(...a);
try {
  await p.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  const ctrls = await p.evaluate(() => [...document.querySelectorAll('button,[role="button"],a')]
    .map(e => ({ tid: e.getAttribute('data-test-id'), al: e.getAttribute('aria-label'), txt:(e.innerText||'').trim().slice(0,22) }))
    .filter(x => (x.al||'').match(/edit|save|board/i) || (x.tid||'').match(/edit|board/i) || (x.txt||'').match(/^Edit|^Save$/)));
  log('pin controls:', JSON.stringify(ctrls));
  await p.locator('button[aria-label="More actions"]:not([data-test-id])').first().click({ force: true });
  await p.waitForTimeout(2200);
  log('more-actions menu:', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('[role="menuitem"],[role="menu"] div,[role="dialog"] div')]
    .map(e => (e.innerText||'').trim()).filter(t => t && t.length < 26).slice(0, 20))));
  await p.getByText(/^Edit Pin$|^Edit$/).first().click({ force: true });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `/tmp/pin-edit-${id}.png` });
  const dd = await p.evaluate(() => [...document.querySelectorAll('button,[role="button"],[role="combobox"]')]
    .map(e => ({ tid: e.getAttribute('data-test-id'), al: e.getAttribute('aria-label'), txt:(e.innerText||'').trim().slice(0,30) }))
    .filter(x => (x.tid||'').match(/board/i) || (x.txt||'').match(/Reveal ideas/i)));
  log('board dropdown candidates:', JSON.stringify(dd));
  log('dialog fields:', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('[role="dialog"] input,[role="dialog"] textarea,[role="dialog"] div[contenteditable="true"]')]
    .map(e => ({ tag:e.tagName, id:e.id, ph:e.placeholder, val:((e.value!==undefined?e.value:e.innerText)||'').slice(0,60) })))));
  const picker = p.locator('[role="dialog"]').getByText('Reveal ideas', { exact: true }).first();
  await picker.click({ force: true });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `/tmp/pin-board-list-${id}.png` });
  log('board options:', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('[role="dialog"] div,[role="option"],[role="menuitem"]')]
    .map(e => (e.innerText||'').trim()).filter(t => t && t.length < 40 && /ideas|reveals|Pins/i.test(t)).slice(0,12))));
  await p.getByText(target, { exact: true }).first().click({ force: true });
  log('selected board:', target);
  await p.waitForTimeout(1500);
  const saveBtn = p.locator('[data-test-id="pin-edit-save-button"] button, [data-test-id="pin-edit-save-button"]').first();
  if (await saveBtn.count()) await saveBtn.click({ force: true });
  else await p.getByRole('button', { name: /^Save$/ }).last().click({ force: true });
  log('clicked Save');
  await p.waitForTimeout(6000);
  await p.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  log('READBACK:', JSON.stringify(await p.evaluate(() => ({
    board: [...document.querySelectorAll('a[href^="/phuzzlesapp/"]')].map(a=>a.getAttribute('href')).find(h=>!/pins|_saved|_created/.test(h)&&h!=='/phuzzlesapp/')||null,
    dest: [...document.querySelectorAll('a[href^="http"]')].map(a=>a.href).find(h=>h.includes('phuzzles.app'))||null,
    video: !!document.querySelector('video'),
    txt: document.body.innerText.replace(/\n+/g,' | ').slice(0,260),
  }))));
} catch (e) { log('ERR', e.message.slice(0,300)); await p.screenshot({ path: `/tmp/pin-move-err-${id}.png` }).catch(()=>{}); }
finally { await ctx.close(); }
