import { chromium } from 'playwright';
const SITES = [
  ['baby-chick.com', ['https://www.baby-chick.com/contact/','https://www.baby-chick.com/write-for-us/']],
  ['theeverymom.com', ['https://theeverymom.com/contact/','https://theeverymom.com/about/']],
  ['craftionary.net', ['https://www.craftionary.net/contact/','https://www.craftionary.net/p/contact.html']],
];
const b = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
for (const [name, urls] of SITES) {
  let done = false;
  for (const u of urls) {
    if (done) break;
    try {
      const r = await p.goto(u, { waitUntil: 'domcontentloaded', timeout: 30000 });
      if (!r || r.status() >= 400) continue;
      await p.waitForTimeout(3500);
      const info = await p.evaluate(() => {
        const t = document.body.innerText || '';
        const mails = [...new Set((t.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)||[]))].slice(0,3);
        const mailto = [...new Set([...document.querySelectorAll('a[href^="mailto:"]')].map(a=>a.getAttribute('href').replace('mailto:','').split('?')[0]))].slice(0,3);
        const form = !!document.querySelector('form input[type=email], form textarea');
        return { mails, mailto, form, title: document.title.slice(0,60) };
      });
      console.log(`${name} ${u}\n   status=${r.status()} form=${info.form} mailto=${JSON.stringify(info.mailto)} text-emails=${JSON.stringify(info.mails)}`);
      if (info.mailto.length || info.mails.length || info.form) done = true;
    } catch (e) { console.log(`${name} ${u} -> ${(e.message||'').slice(0,50)}`); }
  }
}
await b.close(); process.exit(0);
