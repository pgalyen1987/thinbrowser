import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const pages = ctx.pages();
for (const p of pages) console.log("  page: " + p.url());
const page = pages.find(p => /items\/edit/.test(p.url())) || pages[pages.length - 1];
console.log("url: " + page.url());
const d = await page.evaluate(() => {
  const out = [];
  for (const s of document.querySelectorAll("select")) {
    let lab = "";
    let n = s.closest("div,tr,li");
    for (let i = 0; i < 4 && n; i++, n = n.parentElement) {
      const t = (n.innerText || "").replace(/\s+/g," ").trim();
      if (t && t.length < 200) { lab = t.slice(0,80); break; }
    }
    out.push({ label: lab, name: s.name, options: [...s.options].map(o => ({v:o.value, t:o.textContent.trim().slice(0,60)})) });
  }
  const fl = document.body.innerText.match(/File list[\s\S]{0,300}/);
  return { selects: out, fileList: fl ? fl[0].replace(/\s+/g," ").slice(0,300) : null };
});
console.log(JSON.stringify(d, null, 1));
await b.close();
