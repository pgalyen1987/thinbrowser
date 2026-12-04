import { chromium } from 'playwright';
const STUDIO='UCMk7VM-FmjZvkOMQRNjLrSQ';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto(`https://studio.youtube.com/channel/${STUDIO}/videos/upload?d=ud`, { waitUntil:'domcontentloaded', timeout:60000 });
for (const wait of [7000, 8000, 10000]) {
  await p.waitForTimeout(wait);
  const r = await p.evaluate(() => ({
    url: location.href,
    ytcfgPresent: typeof window.ytcfg !== 'undefined',
    channelId: (window.ytcfg && window.ytcfg.get) ? window.ytcfg.get('CHANNEL_ID') : '(no ytcfg.get)',
    // fallbacks worth knowing about
    fromUrl: (location.href.match(/channel\/(UC[\w-]+)/)||[])[1] || null,
    hasUploadDialog: !!document.querySelector('ytcp-uploads-dialog input[name="Filedata"], ytcp-uploads-file-picker input[type=file]'),
    bodyHead: document.body.innerText.replace(/\s+/g,' ').slice(0,120),
  }));
  console.log(JSON.stringify(r));
  if (r.channelId && r.channelId !== '(no ytcfg.get)') break;
}
await p.close(); await b.close();
