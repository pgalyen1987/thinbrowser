import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = b.contexts()[0];
const p = await ctx.newPage();
// TikTok
try {
  await p.goto('https://www.tiktok.com/', { waitUntil:'domcontentloaded', timeout:40000 });
  const tt = await p.evaluate(async () => {
    try { const r = await fetch('/passport/web/account/info/?aid=1988', {credentials:'include'});
          const j = await r.json(); return j?.data?.username ?? null; } catch(e){ return 'ERR'; }
  });
  console.log('TikTok account:', JSON.stringify(tt));
} catch(e){ console.log('TikTok probe failed:', e.message.slice(0,80)); }
// YouTube
try {
  await p.goto('https://studio.youtube.com/', { waitUntil:'domcontentloaded', timeout:50000 });
  await p.waitForTimeout(5000);
  const yt = await p.evaluate(() => ({ url: location.href,
    signedIn: !/accounts\.google\.com|ServiceLogin/.test(location.href),
    channel: (location.href.match(/channel\/(UC[\w-]+)/)||[])[1] || null }));
  console.log('YouTube:', JSON.stringify(yt));
} catch(e){ console.log('YouTube probe failed:', e.message.slice(0,80)); }
await p.close(); await b.close();
