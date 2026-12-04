// Verify published Pinterest pins: node pin-verify.mjs <pinId> [pinId...]
// Reads back title, destination link, and whether the video has finished processing.
// A fresh video pin needs ~15 min: the "processing" banner clears before the <video> attaches.
import { chromium } from 'playwright';
const ids = process.argv.slice(2);
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
for (const id of ids) {
  await p.goto(`https://www.pinterest.com/pin/${id}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(9000);
  console.log(id, JSON.stringify(await p.evaluate(() => ({
    video: !!document.querySelector('video'),
    dur: (document.body.innerText.match(/\d+:\d\d\s*\/\s*\d+:\d\d/) || [])[0] || null,
    processing: /processing|only visible to you/i.test(document.body.innerText),
    dest: [...document.querySelectorAll('a[href^="http"]')].map(a => a.href).find(h => h.includes('phuzzles.app')) || null,
    txt: document.body.innerText.replace(/\n+/g, ' | ').slice(0, 160),
  }))));
}
await ctx.close();
