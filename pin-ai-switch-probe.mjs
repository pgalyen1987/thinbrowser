// PIN_ID=... node pin-ai-switch-probe.mjs
// Reads the REAL checked state of the Edit Pin dialog's switches. input.value is "on" for any
// checkbox whether or not it is checked, so value is not evidence; .checked / aria-checked is.
import { chromium } from 'playwright';
const id = process.env.PIN_ID;
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
try {
  await p.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(7000);
  await p.locator('button[aria-label="More actions"]:not([data-test-id])').first().click({ force: true });
  await p.waitForTimeout(1500);
  await p.getByText(/^Edit Pin$|^Edit$/).first().click({ force: true });
  await p.waitForTimeout(3500);
  console.log(JSON.stringify(await p.evaluate(() => ({
    switches: [...document.querySelectorAll('input[type=checkbox], [role=switch]')].map(e => ({
      id: e.id || e.getAttribute('aria-label') || '(anon)',
      type: e.type || e.getAttribute('role'),
      checked: e.checked,
      aria: e.getAttribute('aria-checked'),
    })),
    aiText: [...document.querySelectorAll('[role=dialog] *')].map(e => (e.innerText||'').trim())
      .filter(t => /\bAI\b|generated|synthetic/i.test(t) && t.length < 190)
      .filter((v,i,s) => s.indexOf(v) === i).slice(0, 6),
  })), null, 1));
} catch (e) { console.log('ERR', e.message.slice(0,300)); }
finally { await ctx.close(); }
