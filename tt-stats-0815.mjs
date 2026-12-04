// cookie-less per-video public stats for tonight's five reveal clips
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const VIDS = [
  ["bread", "7712422405179821325", "2026-11-26T05:19:00-05:00"],
  ["rain",  "7712435839820778766", "2026-11-26T06:10:00-05:00"],
  ["bloom", "7712435860704218381", "2026-11-26T06:11:00-05:00"],
  ["mug",   "7712450855517146381", "2026-11-26T07:09:00-05:00"],
  ["walk",  "7712451546297928973", "2026-11-26T07:11:00-05:00"],
];
const now = Date.now();
console.log("read at", new Date(now).toLocaleString("en-CA", { timeZone: "America/New_York", hour12: false }), "ET  (cookie-less)");
for (const [key, id, posted] of VIDS) {
  const url = `https://www.tiktok.com/@rebelstudiossoftware/video/${id}`;
  let line = { key, id, http: 0 };
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" } });
    const html = await r.text();
    line.http = r.status;
    const pick = (re) => { const m = html.match(re); return m ? m[1] : null; };
    line.play = pick(/"playCount":(\d+)/);
    line.digg = pick(/"diggCount":(\d+)/);
    line.comment = pick(/"commentCount":(\d+)/);
    line.share = pick(/"shareCount":(\d+)/);
    line.privateItem = pick(/"privateItem":(true|false)/);
    const d = pick(/"desc":"((?:[^"\\]|\\.)*)"/);
    line.desc = d ? JSON.parse('"' + d + '"') : null;
  } catch (e) { line.err = String(e).slice(0, 80); }
  const ageH = ((now - Date.parse(posted)) / 3600e3).toFixed(1);
  console.log(`${key.padEnd(6)} age=${ageH}h http=${line.http} play=${line.play} likes=${line.digg} comments=${line.comment} shares=${line.share} private=${line.privateItem}`);
  console.log(`       link_in_caption=${line.desc ? /phuzzles\.app/i.test(line.desc) : "?"}  desc="${(line.desc||"").replace(/\n/g," ").slice(0,110)}"`);
  await new Promise(r => setTimeout(r, 1200));
}
