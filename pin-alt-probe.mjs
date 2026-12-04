// PIN_ID=... node pin-alt-probe.mjs  — opens the real Edit Pin dialog and dumps all fields
import { chromium } from 'playwright';
const id = process.env.PIN_ID;
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
const log = (...a) => console.log(...a);
try {
  await p.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  await p.locator('button[aria-label="More actions"]:not([data-test-id])').first().click({ force: true });
  await p.waitForTimeout(2000);
  await p.getByText(/^Edit Pin$|^Edit$/).first().click({ force: true });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `/tmp/pin-alt-${id}.png`, fullPage: true });
  log('DIALOG FIELDS:', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('[role="dialog"] input,[role="dialog"] textarea,[role="dialog"] div[contenteditable="true"]')]
    .map(e => ({ tag:e.tagName, id:e.id, tid:e.getAttribute('data-test-id'), al:e.getAttribute('aria-label'), ph:e.placeholder, val:((e.value!==undefined?e.value:e.innerText)||'').slice(0,80) })))));
  log('ALT LABELS:', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('[role="dialog"] *')]
    .map(e => (e.getAttribute && (e.getAttribute('aria-label')||'')) ).filter(t => /alt/i.test(t)))));
} catch (e) { log('ERR', e.message.slice(0,300)); await p.screenshot({ path: `/tmp/pin-alt-err-${id}.png` }).catch(()=>{}); }
finally { await ctx.close(); }
