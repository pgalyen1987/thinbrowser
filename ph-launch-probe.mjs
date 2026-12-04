import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto('https://www.producthunt.com/posts/phuzzles/edit', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(3500);
const d = await p.evaluate(() => {
  const vis = e => { const r=e.getBoundingClientRect(); const s=getComputedStyle(e);
    return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none'; };
  const fields=[...document.querySelectorAll('input,textarea')].map(e=>({n:e.name||e.placeholder||'',type:e.type,vis:vis(e),v:(e.value||'').slice(0,45)})).filter(x=>x.n);
  const tabs=[...document.querySelectorAll('[role="tab"],nav a,button')].map(e=>e.textContent.trim()).filter(t=>t&&t.length<28).slice(0,25);
  return { url: location.href, fields, tabs, bodyStart: document.body.innerText.slice(0,320) };
});
console.log(JSON.stringify(d,null,1));
await p.close(); await b.close();
