import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
for (const u of ['https://www.producthunt.com/products/phuzzles/phuzzles/edit',
                 'https://www.producthunt.com/posts/phuzzles/edit']) {
  try {
    await p.goto(u, { waitUntil:'domcontentloaded', timeout:40000 });
    await p.waitForTimeout(2500);
    const d = await p.evaluate(() => ({
      url: location.href,
      h1: (document.querySelector('h1')||{}).innerText || null,
      fields: [...document.querySelectorAll('input,textarea')].map(e=>({n:e.name||e.placeholder||'',v:(e.value||'').slice(0,60)})).filter(x=>x.n).slice(0,8),
    }));
    console.log(JSON.stringify(d,null,1));
  } catch(e) { console.log(u, 'ERR', e.message.slice(0,80)); }
}
await p.close(); await b.close();
