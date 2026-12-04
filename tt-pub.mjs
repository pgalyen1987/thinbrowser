// cookie-less public read of @rebelstudiossoftware: videoCount, signature, latest video captions
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const r = await fetch("https://www.tiktok.com/@rebelstudiossoftware", { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" } });
const html = await r.text();
console.log("HTTP", r.status, "bytes", html.length);
const m = html.match(/"videoCount":(\d+)/);
console.log("videoCount:", m ? m[1] : "NOT FOUND");
const f = html.match(/"followerCount":(\d+)/); console.log("followerCount:", f ? f[1] : "?");
const s = html.match(/"signature":"((?:[^"\\]|\\.)*)"/);
console.log("signature:", s ? JSON.parse('"' + s[1] + '"') : "NOT FOUND");
const ids = [...new Set([...html.matchAll(/"video\/(\d{15,})"|\/video\/(\d{15,})/g)].map(x => x[1] || x[2]))];
console.log("video ids seen:", ids.slice(0, 10).join(" "));
const descs = [...new Set([...html.matchAll(/"desc":"((?:[^"\\]|\\.)*)"/g)].map(x => { try { return JSON.parse('"' + x[1] + '"'); } catch { return x[1]; } }))].filter(d => d && d.length > 5);
console.log("--- descs ---");
for (const d of descs.slice(0, 12)) console.log(" *", d.replace(/\n/g, " ⏎ "));
