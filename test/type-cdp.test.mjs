// `type` (real per-key keystrokes) and `cdp` (raw DevTools protocol passthrough).
//
// WHY THEY EXIST. `fill` sets a value and fires one input event — right and fast for almost every
// field. But some fields only believe genuine keystrokes (masked inputs, keypress-only search
// boxes, submit buttons gated on real typing), and some questions the curated tools don't answer
// need the DevTools protocol itself. `type` and `cdp` are the two escape hatches, so they get a
// test. Both skip loudly where Chromium cannot launch — a red test about a missing binary reads
// like a broken feature.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

process.env.TB_EPHEMERAL = "1"; // a throwaway profile: never touch the owner's live session
const b = await import("../src/browser.mjs");
const page = (name) => pathToFileURL(join(import.meta.dirname, "fixtures", name)).href;

let skip = false;
before(async () => {
  try { await b.open(page("form.html")); }
  catch (e) { console.log(`# SKIP type/cdp tests: no browser (${String(e.message).split("\n")[0].slice(0, 80)})`); skip = true; }
});
after(() => b.close());

test("type lands the value with real keystrokes", async (t) => {
  if (skip) return t.skip("no browser");
  const out = await b.type("Email", "pat@example.com");
  assert.match(out, /typed into .*Email/i);
  assert.equal(await b.js("document.getElementById('email').value"), "pat@example.com");
});

test("type clears by default and appends with clear:false", async (t) => {
  if (skip) return t.skip("no browser");
  await b.type("Email", "abc");                       // clears first -> exactly "abc"
  assert.equal(await b.js("document.getElementById('email').value"), "abc");
  await b.type("Email", "def", { clear: false });     // appends -> "abcdef"
  assert.equal(await b.js("document.getElementById('email').value"), "abcdef");
});

test("type submit presses Enter", async (t) => {
  if (skip) return t.skip("no browser");
  const out = await b.type("Email", "x@y.z", { submit: true });
  assert.match(out, /pressed Enter/);
});

// The cdp tool speaks the DevTools protocol, so it is Chromium-only BY DESIGN and says so politely
// on another engine. These two asserted the success text whatever the engine, which turned that
// correct refusal into two red tests on every Firefox and WebKit run.
const notChromium = (process.env.TB_BROWSER || "chromium").toLowerCase() !== "chromium";

test("cdp sends a raw method and returns the result", async (t) => {
  if (skip) return t.skip("no browser");
  if (notChromium) return t.skip("cdp is Chromium-only: the DevTools protocol is Chromium's");
  const out = await b.cdp("Browser.getVersion");
  assert.match(out, /Browser\.getVersion ->/);
  assert.match(out, /product/i);
});

test("cdp passes params through", async (t) => {
  if (skip) return t.skip("no browser");
  if (notChromium) return t.skip("cdp is Chromium-only: the DevTools protocol is Chromium's");
  const out = await b.cdp("Runtime.evaluate", { expression: "6*7", returnByValue: true });
  assert.match(out, /\b42\b/);
});

test("cdp rejects a non-method with a usage hint", async (t) => {
  if (skip) return t.skip("no browser");
  const out = await b.cdp("notamethod");
  assert.match(out, /cdp needs a method/);
});
