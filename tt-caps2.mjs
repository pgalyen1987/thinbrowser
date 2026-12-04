const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
for (const id of ["7712450855517146381","7712451546297928973"]) {
  const u = `https://www.tiktok.com/@rebelstudiossoftware/video/${id}`;
  const r = await fetch(u, { headers:{ "user-agent":UA, "accept-language":"en-US,en;q=0.9" }});
  const h = await r.text();
  const m = h.match(/"desc":"((?:[^"\\]|\\.)*)"/);
  const p = h.match(/"privateItem":(true|false)/);
  console.log(`${id}  HTTP ${r.status}  privateItem=${p?p[1]:"?"}`);
  console.log(`   desc: ${m ? JSON.parse('"'+m[1]+'"') : "NOT FOUND"}`);
}
