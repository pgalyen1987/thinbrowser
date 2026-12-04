import { chromium } from 'playwright';
const ID='1Ad9XdJAWfM';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto(`https://studio.youtube.com/video/${ID}/edit`, { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(10000);
const d = await p.evaluate(() => {
  const t = document.body.innerText.replace(/\s+/g,' ');
  const vis = (t.match(/\b(Public|Private|Unlisted|Scheduled)\b/g)||[]).slice(0,4);
  const proc = (t.match(/(Processing[^.]{0,40}|HD[^.]{0,20}|Checks[^.]{0,30})/g)||[]).slice(0,3);
  return { visibilityWords: vis, processing: proc };
});
console.log(JSON.stringify(d));
await p.close();
for (const n of [1,2]) {
  const r = await fetch(`https://www.youtube.com/oembed?url=https://youtube.com/shorts/${ID}&format=json`);
  console.log('oembed attempt', n, '->', r.status);
  if (r.status === 200) { console.log(JSON.stringify(await r.json()).slice(0,200)); break; }
  await new Promise(s=>setTimeout(s, 45000));
}
await b.close();
