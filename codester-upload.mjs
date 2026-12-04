import { chromium } from "playwright";

// node codester-upload.mjs <itemId> <slug> <absZipPath> [--submit]
const [id, slug, zip] = process.argv.slice(2);
const SUBMIT = process.argv.includes("--submit");
const log = (s) => console.log(s);

const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];

// Keep the tab count sane: close leftover codester tabs from earlier runs.
for (const p of ctx.pages()) {
  if (/codester\.com/.test(p.url())) await p.close().catch(() => {});
}
const page = await ctx.newPage();

const dumpSelects = () =>
  page.evaluate(() => {
    const out = [];
    for (const s of document.querySelectorAll("select")) {
      if (s.name === "SelectSection" || s.name === "status") continue;
      let lab = "";
      let n = s.parentElement;
      for (let i = 0; i < 5 && n; i++, n = n.parentElement) {
        const t = (n.innerText || "").replace(/\s+/g, " ").trim();
        if (/main file|screenshot|preview image|icon/i.test(t)) { lab = t.slice(0, 50); break; }
      }
      out.push({ label: lab, name: s.name, opts: [...s.options].map((o) => o.textContent.trim().slice(0, 70)) });
    }
    return out;
  });

try {
  await page.goto(`https://www.codester.com/items/edit/${id}/${slug}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(3000);
  await (await page.$('a:has-text("Advanced")')).click();
  await page.waitForTimeout(3500);

  const before = await page.evaluate(() => {
    const p = document.querySelector('input[name*=price i]');
    return p ? p.value : null;
  });
  log(`guard: price=${before}`);
  log("selects BEFORE upload: " + JSON.stringify(await dumpSelects()));

  const base = zip.split("/").pop();
  const already = await page.evaluate((bn) =>
    [...document.querySelectorAll("select[name=main_file] option")].some((o) => o.textContent.includes(bn)), base);
  let ok = already;
  if (already) {
    log(`${base} is ALREADY in the file list (earlier run) — not uploading again`);
  } else {
    const fi = await page.$("input[type=file]");
    await fi.setInputFiles(zip);
    log(`uploading ${base} …`);
  }
  if (!ok)
  for (let i = 0; i < 90; i++) {
    await page.waitForTimeout(2000);
    // ONLY the main_file select counts. The dropzone prints the filename as soon as the transfer
    // starts, so matching page text broke out of this loop while the select was still empty.
    const hit = await page.evaluate((bn) =>
      [...document.querySelectorAll("select[name=main_file] option")].some((o) =>
        o.textContent.includes(bn)
      ), base);
    if (hit) { ok = true; break; }
    if (i && i % 10 === 0) log(`  …${i * 2}s`);
  }
  log("upload visible: " + ok);
  const sels = await dumpSelects();
  log("selects AFTER upload: " + JSON.stringify(sels, null, 1));

  // Choose the Main file select, then the option naming our zip (fall back to the last option).
  const picked = await page.evaluate((bn) => {
    const s = document.querySelector("select[name=main_file]");
    if (!s) return "no-main-select";
    // Last matching option = the most recent upload of this name.
    const opts = [...s.options].filter((o) => o.value && o.textContent.includes(bn));
    if (!opts.length) return "no-option-for:" + bn;
    const opt = opts[opts.length - 1];
    s.value = opt.value;
    s.dispatchEvent(new Event("change", { bubbles: true }));
    // Prove nothing else was touched.
    const others = ["icon", "preview", "theme_preview", "screenshots"]
      .map((n) => { const e = document.querySelector(`select[name=${n}]`); return e ? `${n}=${e.value || "(empty)"}` : null; })
      .filter(Boolean);
    return "set:" + opt.textContent.trim() + " | untouched: " + others.join(", ");
  }, base);
  log("main file -> " + picked);
  if (!picked.startsWith("set:")) throw new Error(picked);

  const comment = await page.$('textarea[name*=comment i]');
  if (comment) await comment.fill(
    "File replacement only. Adds the GNU GPL licence text (the plugin headers declare " +
    "GPL-3.0-or-later), removes an internal notes file, and where the add-on needs a free parent " +
    "plugin the zip now holds both installable plugin zips plus an INSTALL.txt. No change to " +
    "price, title, description or tags."
  );

  // The attestation is name=source_license / id=got_proper_licenses. Named explicitly so this
  // can never wander onto free_request or sale_request, which sit beside it and would opt the
  // item into free-file-of-the-week or a 50% flash sale.
  const rights = await page.$('input[name=source_license]');
  if (!rights) throw new Error("rights checkbox (source_license) not found");
  await rights.check();
  const promo = await page.evaluate(() => ({
    free: document.querySelector('input[name=free_request]')?.checked,
    sale: document.querySelector('input[name=sale_request]')?.checked,
    rights: document.querySelector('input[name=source_license]')?.checked,
  }));
  log("checkboxes -> " + JSON.stringify(promo));
  if (promo.free || promo.sale) throw new Error("a promo opt-in got checked — aborting");

  const after = await page.evaluate(() => {
    const p = document.querySelector('input[name*=price i]');
    return p ? p.value : null;
  });
  if (after !== before) throw new Error(`price changed ${before} -> ${after}`);
  log(`guard ok: price still ${after}`);

  if (!SUBMIT) { log("DRY RUN — not submitting"); await b.close(); process.exit(0); }

  await page.click('button:has-text("Submit for review"), input[value*="Submit" i]');
  await page.waitForTimeout(9000);
  log("url after submit: " + page.url());
  log("result: " + (await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 350))));
  await page.screenshot({ path: `/tmp/claude-1000/s/930104261892/scratchpad/codester-${id}.png` });
} catch (e) {
  log("ERROR " + String(e.message).split("\n")[0]);
  await page.screenshot({ path: `/tmp/claude-1000/s/930104261892/scratchpad/codester-err-${id}.png` }).catch(() => {});
}
await b.close();
