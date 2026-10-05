// Regressions from the bug hunt of 2026-10-05. Every test here failed on the code before its fix;
// the comment on each says what the old code did.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const dir = mkdtempSync(join(tmpdir(), "ab-hunt-"));
process.env.TB_EPHEMERAL = "1";
// .txt so every engine displays it rather than offering it as a download; the guard is about the
// path, not the extension.
process.env.TB_CREDS = join(dir, "creds.txt");
process.env.TB_DOWNLOADS = join(dir, "downloads");
writeFileSync(process.env.TB_CREDS, "FAKE_TOKEN=tok-fake-5150\nFAKE_PW=pw-fake-0707\n");
const SECRET = /tok-fake-5150|pw-fake-0707/;
const b = await import("../src/browser.mjs");
const page = (name) => pathToFileURL(join(import.meta.dirname, "fixtures", name)).href;
after(() => b.close());

// ── secrets: the promise is that a value fill_secret types never comes back in a reply ──

test("inspect never shows a value fill_secret typed, nor a password", async () => {
  // Old: inspect printed the field's value as its text, and again as the value attribute a page
  // mirrors (React does) - the key itself, for a password field too.
  await b.open(page("secret.html"));
  await b.fillSecret("API key", "FAKE_TOKEN");
  await b.fillSecret("Password", "FAKE_PW");
  await b.fillSecret("Mirrored key", "FAKE_TOKEN");
  for (const t of ["API key", "Password", "Mirrored key"]) {
    const out = await b.inspect(t);
    assert.doesNotMatch(out, SECRET, `inspect ${t} leaked it:\n${out}`);
    assert.match(out, /\(secret\)/);
  }
  assert.equal(await b.js("document.getElementById('k').value"), "tok-fake-5150"); // the page has it
});

test("a screenshot paints over a field fill_secret filled", async () => {
  // Old: the API key was drawn in plain text in the image the model receives. Checked by sampling
  // the pixel at the field's centre, not by trusting the option was passed.
  const shot = await b.screenshot();
  assert.match(shot.note, /3 secret fields masked/);
  const box = JSON.parse(await b.js("JSON.stringify(document.getElementById('k').getBoundingClientRect())"));
  const [x, y] = [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
  const px = JSON.parse(await b.js(`(async () => {
    const i = new Image(); i.src = "data:image/jpeg;base64,${shot.image}"; await i.decode();
    const c = document.createElement("canvas"); c.width = i.width; c.height = i.height;
    const g = c.getContext("2d"); g.drawImage(i, 0, 0);
    return JSON.stringify([...g.getImageData(${x}, ${y}, 1, 1).data]);
  })()`));
  // Playwright's mask colour is #FF00FF; JPEG moves it a little.
  assert.ok(px[0] > 200 && px[1] < 80 && px[2] > 200, `pixel at the key field is ${px}, not the mask`);
});

test("the credentials file cannot be opened, uploaded or overwritten through other tools", async () => {
  // Old: open(file://…creds) returned every value in its text; upload would post the file.
  const viaOpen = await b.open(pathToFileURL(process.env.TB_CREDS).href);
  assert.match(viaOpen, /^refused:/);
  assert.doesNotMatch(viaOpen, SECRET);
  await b.open(page("upload.html"));
  assert.match(await b.upload('button "Upload a file"', [process.env.TB_CREDS]), /^refused:/);
  const shot = await b.screenshot(process.env.TB_CREDS);
  assert.match(shot.note, /NOT saved/);
  assert.match(readFileSync(process.env.TB_CREDS, "utf8"), /^FAKE_TOKEN=/); // still the creds file
  // Reached another way (a click in a file:// directory listing, back, a tab): still not described.
  await (await b.session()).goto(pathToFileURL(process.env.TB_CREDS).href);
  assert.match(await b.snapshot(), /^refused:/);
  assert.match(await b.read(), /^refused:/);
  await assert.rejects(b.screenshot(), /refused/);
});

test("a screenshot that could not be saved says so", async () => {
  // Old: "also saved to <path>" whether or not the write worked.
  await b.open(page("fill.html")); // off the credentials file the last test ended on
  const shot = await b.screenshot(join(dir, "no-such-dir", "shot.jpg"));
  assert.match(shot.note, /NOT saved to .*no-such-dir/);
  assert.ok(shot.image.length > 0); // the picture itself still comes back
});

// ── filling and picking ──

test("fill with no value types nothing and says so", async () => {
  // Old: typed the word "undefined" into the field and replied "filled".
  await b.open(page("fill.html"));
  assert.match(await b.fill("Name"), /needs a value/);
  assert.equal(await b.js("document.getElementById('name').value"), "");
});

test("a batch fill keeps filled, missing and would-not-take-text apart, without a 30s stall", async () => {
  // Old: a read-only field cost Playwright's 30s default, then was listed as filled AND as missing.
  await b.open(page("fill.html"));
  const t0 = Date.now();
  const out = await b.fill(undefined, undefined, { fields: [{ target: "Name", value: "Pat" }, { target: "Locked", value: "x" }] });
  assert.ok(Date.now() - t0 < 15000, `took ${Date.now() - t0}ms`);
  assert.match(out, /filled 1: field "Name"/);
  assert.match(out, /would not take text.*field "Locked"/);
  assert.doesNotMatch(out, /no visible field matched/);
});

test("a batch submit presses Enter in the last field that took text, and says so only if it did", async () => {
  // Old: with the last listed field missing, nothing was pressed and the reply said "pressed Enter".
  await b.open(page("fill.html"));
  const out = await b.fill(undefined, undefined, { fields: [{ target: "Name", value: "Pat" }, { target: "No such field", value: "x" }], submit: true });
  assert.match(out, /pressed Enter/);
  assert.equal(await b.js("document.getElementById('out').textContent"), "submitted Pat");
  await b.open(page("fill.html"));
  const none = await b.fill(undefined, undefined, { fields: [{ target: "No such field", value: "x" }], submit: true });
  assert.match(none, /Enter was not pressed/);
  assert.equal(await b.js("document.getElementById('out').textContent"), "");
});

test("a <select> without the option says so in seconds and names what it offers", async () => {
  // Old: two of Playwright's 30s waits back to back - a misspelt option cost a minute.
  await b.open(page("fill.html"));
  const t0 = Date.now();
  const out = await b.select("Plan", "Enterprise");
  assert.ok(Date.now() - t0 < 10000, `took ${Date.now() - t0}ms`);
  assert.match(out, /no option "Enterprise".*"Free", "Pro"/);
  assert.match(await b.select("Plan", "Pro"), /picked "Pro"/);   // by label
  assert.equal(await b.js("document.getElementById('plan').value"), "pro");
  assert.match(await b.select("Plan", "free"), /picked "free"/);  // by value, as before
  assert.equal(await b.js("document.getElementById('plan').value"), "free");
});

test("confirm: true is spent by its own click, not left armed for the next confirm", async () => {
  // Old: a click with confirm: true that raised no confirm left the permission armed, and Enter on
  // a Delete button later answered "Delete everything?" with yes.
  await b.open(page("fill.html"));
  await b.click('button "Save"', { confirm: true, snap: false });
  await b.js("document.getElementById('del').focus()");
  const out = await b.press("Enter");
  assert.match(out, /a confirm said: "Delete everything\?" \(dismissed/);
  assert.equal(await b.js("document.getElementById('out').textContent"), "kept");
});

// ── frames, tabs, network ──

test("clicking inside an iframe does not hide the frame's other controls", async () => {
  // Old: the overlay check measured the point against the main page and looked it up inside the
  // frame, hit Bravo 300px below Alpha, called it an overlay and hid it.
  const s = await b.open(page("frame-offset.html"));
  const ref = s.match(/\[(f\d+e\d+)\] button "Alpha"/)[1];
  const out = await b.click(ref, { snap: false });
  assert.doesNotMatch(out, /overlay/);
  const p = await b.session();
  const frame = p.frames().find((f) => f.url().endsWith("frame-offset-inner.html"));
  assert.equal(await frame.evaluate(() => document.getElementById("b").style.visibility), "");
  assert.equal(await frame.title(), "Alpha clicked");
});

test("tabs to: an explicit switch wins over a popup that lands while it happens", async () => {
  // The WebKit CI failure of 2026-10-05: a late receipt tab fired the context's "page" handler
  // mid-switch, and "switched to it" described the popup. Deterministic here: the event is fired at
  // the moment the switch brings its tab to the front.
  await b.open(page("downloads.html"));
  const ours = await b.session();
  const popup = await ours.context().newPage(); // the tool follows a new tab, as it should
  await popup.goto(page("framed.html"));
  const front = ours.bringToFront.bind(ours);
  ours.bringToFront = async () => { ours.context().emit("page", popup); return front(); };
  try {
    const out = await b.tabs({ to: "downloads.html" });
    assert.match(out, /switched to it/);
    assert.match(out, /Export CSV/);
    assert.doesNotMatch(out, /Card details/);
    assert.equal(await b.js("document.title"), "Export"); // and later calls drive that tab
  } finally {
    delete ours.bringToFront;
    await popup.close();
  }
});

test("thirdParty catches a tracker under a country's second-level domain", async () => {
  // Old: only the last two labels were compared, so on shop.example.co.uk a pixel on
  // tracker.co.uk was "co.uk" = "co.uk", first-party, and filtered out. Routed, so no DNS is used.
  const ctx = (await b.session()).context();
  await ctx.route("http://shop.example.co.uk/**", (r) => r.fulfill({ contentType: "text/html", body: '<title>Shop</title><h1>Shop</h1><img src="http://pixel.tracker.co.uk/p.gif"><img src="http://cdn.example.co.uk/a.gif">' }));
  await ctx.route(/\.(tracker|example)\.co\.uk\/.*\.gif$/, (r) => r.fulfill({ contentType: "image/gif", body: "GIF89a" }));
  try {
    await b.open("http://shop.example.co.uk/");
    const out = await b.network({ thirdParty: true });
    assert.match(out, /pixel\.tracker\.co\.uk/);
    assert.doesNotMatch(out, /cdn\.example\.co\.uk/); // same site: not third-party
  } finally {
    await ctx.unrouteAll({ behavior: "ignoreErrors" });
  }
});

// ── finding things ──

test("a role-and-name target prefers the exact name over an earlier partial one", async () => {
  // Old: both role candidates were substring matches (Playwright's default), so the exact pass
  // never happened and 'button "Save"' pressed the "Save draft" that came first.
  await b.open(page("names.html"));
  const out = await b.click('button "Save"', { snap: false });
  assert.match(out, /clicked button "Save"$/m);
  assert.equal(await b.js("document.title"), "saved");
});

test("snapshot scope takes a CSS selector with quotes in it", async () => {
  // Old: an unescaped [data-ab="…"] lookup ran first and threw "not a valid selector".
  await b.open(page("names.html"));
  const s = await b.snapshot({ scope: 'form[name="login"]' });
  assert.match(s, /textbox "User"/);
  assert.doesNotMatch(s, /button "Save draft"/); // only the form's controls
});

test("two downloads with the same name are both kept", async () => {
  // Old: both were saved to downloads/report.csv, so the second replaced the first on disk while
  // the list still showed two files.
  await b.open(page("two-exports.html"));
  await b.click("January", { snap: false });
  await b.downloads({ waitSeconds: 5 });
  await b.click("February", { snap: false });
  await b.downloads({ waitSeconds: 5 });
  const files = readdirSync(process.env.TB_DOWNLOADS).sort();
  assert.deepEqual(files, ["report (1).csv", "report.csv"]);
  const bodies = files.map((f) => readFileSync(join(process.env.TB_DOWNLOADS, f), "utf8")).sort();
  assert.deepEqual(bodies, ["first export", "second export"]);
  assert.match(await b.downloads(), /report \(1\)\.csv/);
});

test("a contenteditable field fill_secret filled is never named or quoted by its contents", async () => {
  // Old: its text is its value, so fill_secret's own reply said `filled div "<the key>"`, and the
  // snapshot named the element by the key and quoted it again in the text; read did too.
  const s = await b.open(page("secret-editor.html"));
  const ref = s.match(/\[(e\d+)\] div "Token"/)[1];
  const out = await b.fillSecret(ref, "FAKE_TOKEN");
  assert.doesNotMatch(out, SECRET, out);
  assert.match(out, /filled div "Token"/);
  const snap = await b.snapshot();
  assert.doesNotMatch(snap, SECRET, snap);
  assert.match(snap, /div "Token" = \(secret\)/);
  assert.doesNotMatch(await b.read(), SECRET);
  assert.doesNotMatch(await b.inspect(ref), SECRET);
  assert.equal(await b.js(`document.querySelector('[data-ab="${ref}"]').innerText.trim()`), "tok-fake-5150"); // the page has it
});
