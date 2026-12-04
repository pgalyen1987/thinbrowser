import { chromium } from 'playwright';
for (const port of [9222, 9333]) {
  try {
    const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    const ctx = b.contexts()[0];
    const p = await ctx.newPage();
    await p.goto('https://www.tiktok.com/', { waitUntil:'domcontentloaded', timeout:40000 });
    await p.waitForTimeout(2500);
    const tt = await p.evaluate(async () => {
      try { const r = await fetch('/passport/web/account/info/?aid=1988',{credentials:'include'});
            const j = await r.json(); return j?.data?.username ?? null; } catch(e){ return 'ERR'; }
    });
    console.log(`:${port} TikTok =`, JSON.stringify(tt));
    await p.close(); await b.close();
  } catch(e) { console.log(`:${port} unreachable`, e.message.slice(0,60)); }
}
