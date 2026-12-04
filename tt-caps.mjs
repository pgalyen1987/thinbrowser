const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ids = { bread:"7712422405179821325", rain:"7712435839820778766", bloom:"7712435860704218381" };
for (const [tag,id] of Object.entries(ids)) {
  const r = await fetch(`https://www.tiktok.com/@rebelstudiossoftware/video/${id}`, { headers:{ "user-agent":UA, "accept-language":"en-US,en;q=0.9" }});
  const h = await r.text();
  const m = h.match(/"desc":"((?:[^"\\]|\\.)*)"/);
  let d = m ? JSON.parse('"'+m[1]+'"') : "?";
  console.log(`${tag} [HTTP ${r.status}]: ${JSON.stringify(d)}`);
}
