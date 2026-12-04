import { chromium } from 'playwright';
const ctx = await chromium.launchPersistentContext('/home/me/.cache/shared-browser', {
  headless: true, args: ['--no-sandbox'], viewport: { width: 1400, height: 1000 },
});
const p = await ctx.newPage();
for (const url of ['https://www.pinterest.com/settings/claim/','https://www.pinterest.com/settings/profile/','https://www.pinterest.com/phuzzlesapp/']) {
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(7000);
    const out = await p.evaluate(() => ({
      url: location.href,
      text: document.body.innerText.replace(/\n+/g,' | ').slice(0, 1400),
      inputs: [...document.querySelectorAll('input,textarea')].map(i=>({id:i.id,name:i.name,ph:i.placeholder,val:(i.value||'').slice(0,80)})).slice(0,25),
    }));
    console.log('=====', url, '\n', JSON.stringify(out, null, 1));
  } catch (e) { console.log('ERR', url, e.message); }
}
await ctx.close();
