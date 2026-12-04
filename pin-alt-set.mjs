// PIN_ID=... ALT="..." node pin-alt-set.mjs
// Opens the real Edit Pin dialog, fills #AltTextField, saves, then reopens fresh and reads it back.
import { chromium } from 'playwright';
const id = process.env.PIN_ID, alt = process.env.ALT;
if (!id || !alt) { console.log('need PIN_ID and ALT'); process.exit(1); }
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
const log = (...a) => console.log(...a);
async function openEditDialog() {
  await p.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  await p.locator('button[aria-label="More actions"]:not([data-test-id])').first().click({ force: true });
  await p.waitForTimeout(2000);
  await p.getByText(/^Edit Pin$|^Edit$/).first().click({ force: true });
  await p.waitForTimeout(3500);
}
try {
  await openEditDialog();
  const before = await p.locator('#AltTextField').inputValue().catch(()=>'(none)');
  log('ALT before:', JSON.stringify(before));
  await p.locator('#AltTextField').fill(alt);
  await p.waitForTimeout(800);
  const typed = await p.locator('#AltTextField').inputValue();
  log('ALT typed in field:', JSON.stringify(typed));
  // save
  const saveBtn = p.locator('[data-test-id="pin-edit-save-button"] button, [data-test-id="pin-edit-save-button"]').first();
  if (await saveBtn.count()) await saveBtn.click({ force: true });
  else await p.getByRole('button', { name: /^Save$|^Done$/ }).last().click({ force: true });
  log('clicked Save');
  await p.waitForTimeout(6000);
  // reopen fresh and read back
  await openEditDialog();
  const after = await p.locator('#AltTextField').inputValue().catch(()=>'(none)');
  log('ALT READBACK:', JSON.stringify(after));
  log(after === alt ? 'MATCH ✓' : 'MISMATCH ✗');
} catch (e) { log('ERR', e.message.slice(0,300)); await p.screenshot({ path: `/tmp/pin-altset-err-${id}.png` }).catch(()=>{}); }
finally { await ctx.close(); }
