// Read the live Pinterest profile's public identity fields: display name, username,
// about text, website, and the follower/pin counters. Read-only.
import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
try {
  await p.goto('https://www.pinterest.com/settings/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(6000);
  const fields = await p.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('input, textarea')) {
      out.push({ tag: el.tagName, id: el.id, name: el.name, ph: el.placeholder,
                 val: (el.value || '').slice(0, 400) });
    }
    return { url: location.href, fields: out,
             headings: [...document.querySelectorAll('h1,h2,h3')].map(h => h.innerText.trim()).slice(0, 25) };
  });
  console.log(JSON.stringify(fields, null, 1));
} catch (e) { console.log('ERR', e.message); }
await ctx.close();
