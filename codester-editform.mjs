import { chromium } from "playwright";

const url = process.argv[2];
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const page = await ctx.newPage();
const log = (s) => console.log(s);

await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(3500);
log("title: " + (await page.title()));

const form = await page.evaluate(() => {
  const out = { forms: [], fileInputs: [], buttons: [], currentFile: null };
  for (const f of document.querySelectorAll("form")) {
    out.forms.push({ action: f.getAttribute("action"), method: f.getAttribute("method"), enctype: f.getAttribute("enctype") });
  }
  for (const i of document.querySelectorAll("input[type=file]")) {
    out.fileInputs.push({ name: i.name, id: i.id, accept: i.accept, hidden: i.offsetParent === null });
  }
  for (const e of document.querySelectorAll("button, input[type=submit]")) {
    out.buttons.push({ tag: e.tagName, type: e.getAttribute("type"), name: e.getAttribute("name"), txt: (e.innerText || e.value || "").trim().slice(0, 40) });
  }
  // any text naming the zip currently attached
  const m = document.body.innerText.match(/[\w.-]+\.zip/g);
  out.currentFile = m ? [...new Set(m)] : null;
  return out;
});
log(JSON.stringify(form, null, 1));

// Field names only (no values) so nothing in the listing is disturbed blindly
const fields = await page.evaluate(() =>
  [...document.querySelectorAll("input,select,textarea")]
    .map((e) => `${e.tagName.toLowerCase()}[${e.getAttribute("type") || ""}] name=${e.name || "-"}`)
    .slice(0, 60)
);
log("fields:\n  " + fields.join("\n  "));
await page.screenshot({ path: "/tmp/claude-1000/s/930104261892/scratchpad/codester-edit.png", fullPage: true });
await b.close();
