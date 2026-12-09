// A MODAL IN AN IFRAME USED TO READ AS AN EMPTY PAGE.
//
// settle() watches the main frame, because the mutation observer and the request hooks belong to
// the main document. So a click that opens a cross-origin modal settled instantly and wrongly: the
// main frame WAS quiet, all it had done was add an overlay div, and the reply came back saying
// `overlay: "" covers 99% of the screen` with nothing else in it. Measured 2026-12-08 against a
// Jobvite application form, where the five-step form inside the iframe arrived nine seconds later.
// The honest reading of that reply is "I am blind", so an afternoon went into working around a
// capability that had been there the whole time.
//
// The second half of the same problem: a description like 'button "I AGREE"' never reached inside a
// frame at all, because a page-level getByRole does not pierce an iframe. Every step of that form
// had to be driven by refs parsed out of snapshot text by hand.
import { test } from "node:test";
import assert from "node:assert";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { open, click, snapshot, read, close } from "../src/browser.mjs";

// A parent page and an inner document, with control over how slowly the inner one answers.
function serve({ innerDelay = 0, innerHangs = false, parent }) {
  const s = createServer((q, r) => {
    if (q.url.startsWith("/inner")) {
      if (innerHangs) return; // never answers: the frame stays blank for good
      const send = () => {
        r.writeHead(200, { "Content-Type": "text/html" });
        r.end(`<!doctype html><title>Privacy Agreement - Step 1 of 5</title><body>
          <h1>Privacy Agreement</h1><p>Step 1 of 5</p>
          <button id="agree">I AGREE</button></body>`);
      };
      if (innerDelay) setTimeout(send, innerDelay); else send();
      return;
    }
    r.writeHead(200, { "Content-Type": "text/html" });
    r.end(parent);
  });
  return new Promise((ok) => s.listen(0, "127.0.0.1", () => ok({ s, url: `http://127.0.0.1:${s.address().port}/` })));
}

const APPLY_PAGE = `<!doctype html><title>Careers</title><body>
  <h1>Senior Engineer</h1>
  <button id="apply" onclick="
    var o=document.createElement('div');
    o.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6)';
    var f=document.createElement('iframe');
    f.src='/inner'; f.style.cssText='width:90%;height:90%;margin:2%';
    o.appendChild(f); document.body.appendChild(o);">Apply Now</button>
</body>`;

test("a modal in an iframe is waited for, not reported as a bare overlay", async () => {
  // The inner document takes 2.5s -- longer than the main frame takes to go quiet, which is the
  // whole shape of the bug.
  const { s, url } = await serve({ innerDelay: 2500, parent: APPLY_PAGE });
  try {
    await open(url);
    const out = await click("Apply Now");
    assert.match(out, /I AGREE/,
      "the frame's contents should be in the reply, not just the overlay:\n" + out);
    assert.match(out, /Step 1 of 5/, "the frame's title should be reported:\n" + out);
  } finally { await close().catch(() => {}); s.close(); }
});

test("a button inside an iframe can be clicked by description", async () => {
  const { s, url } = await serve({ parent: APPLY_PAGE });
  try {
    await open(url);
    await click("Apply Now");
    // No ref parsed out of a snapshot by hand: the description alone has to reach into the frame.
    const out = await click('button "I AGREE"');
    assert.match(out, /clicked/i, "the in-frame button was not clicked:\n" + out);
    assert.doesNotMatch(out, /no visible element matches/i,
      "a description still cannot reach into a frame:\n" + out);
    // And it has to SAY which frame, or the caller cannot address that frame's other elements.
    assert.match(out, /frame f1/i, "it did not say the match came from a frame:\n" + out);
  } finally { await close().catch(() => {}); s.close(); }
});

test("a frame that never loads is named, not silently dropped", async () => {
  // Being told "it is still blank, ask again" is a different instruction from being shown an empty
  // page, and only one of them is true. This used to `continue` without a word.
  const { s, url } = await serve({ innerHangs: true, parent: APPLY_PAGE });
  try {
    await open(url);
    await click("Apply Now");
    const out = await snapshot();
    assert.match(out, /frame f1/, "the pending frame went unmentioned:\n" + out);
    assert.match(out, /blank|not finished loading/i,
      "it did not say the frame had not loaded:\n" + out);
  } finally { await close().catch(() => {}); s.close(); }
});

test("a permanently blank iframe does not tax every action", async () => {
  // THE REGRESSION THE FRAME WAIT COULD HAVE CAUSED. Ad slots and tracking pixels use an iframe
  // with no src that a script writes into, and it stays about:blank for the life of the page.
  // Waiting on those would put the full frame budget on every click of an ad-heavy page, so a
  // blank frame counts as pending only when it was given a src to go to.
  const { s, url } = await serve({ parent: `<!doctype html><title>Ads</title><body>
    <h1>An ordinary page</h1>
    <iframe id="slot" style="width:300px;height:250px"></iframe>
    <iframe srcdoc="<p>written in place</p>" style="width:100px;height:50px"></iframe>
    <button onclick="document.title='clicked'">Go</button>
    <script>document.getElementById('slot').contentDocument.write('<p>ad</p>');</script>
  </body>` });
  try {
    await open(url);
    const t0 = Date.now();
    const out = await click("Go");
    const ms = Date.now() - t0;
    assert.match(out, /clicked/i, "the click did not happen:\n" + out);
    assert.ok(ms < 4000,
      `a blank iframe with no src cost ${ms}ms; the frame wait is being spent on frames that will never load`);
  } finally { await close().catch(() => {}); s.close(); }
});

test("read sees the words when they live in a frame", async () => {
  // The main document of an embedded application holds a wrapper and nothing else, so read()
  // answered "no readable text on this page ... try snapshot" about a page covered in text. That is
  // wrong in the most expensive direction: it tells the caller to stop looking.
  const { s, url } = await serve({ parent: `<!doctype html><title>Shell</title><body>
    <div id="app"><iframe src="/inner" style="width:90%;height:400px"></iframe></div>
  </body>` });
  try {
    await open(url);
    const out = await read();
    assert.match(out, /Privacy Agreement/,
      "the frame's text was not read:\n" + out);
    assert.doesNotMatch(out, /no readable text/i,
      "it still claims the page has no text:\n" + out);
    assert.match(out, /frame f1/, "it did not say which frame the text came from:\n" + out);
  } finally { await close().catch(() => {}); s.close(); }
});

test("an ordinary page still reads as it always did", async () => {
  // The frame pass must not change a normal read: it is consulted only when the main document is
  // thin, or every page with an ad iframe would grow a section of ad copy.
  const { s, url } = await serve({ parent: `<!doctype html><title>Article</title><body>
    <main><h1>A real article</h1><p>${"Words a person would actually read. ".repeat(20)}</p></main>
    <iframe src="/inner" style="width:10px;height:10px"></iframe>
  </body>` });
  try {
    await open(url);
    const out = await read();
    assert.match(out, /A real article/);
    assert.doesNotMatch(out, /Privacy Agreement|frame f1/,
      "a page with its own text pulled in frame text it did not need:\n" + out);
  } finally { await close().catch(() => {}); s.close(); }
});

test("a profile another process has open does not kill the session", async (t) => {
  // FIREFOX REFUSES A PROFILE THAT IS ALREADY OPEN; Chromium tolerates it. Measured both ways
  // 2026-12-08. That difference is why the Firefox suite was flaky where the Chromium one was
  // green — `node --test` runs its files in parallel and they shared one profile — and it hits real
  // use too: an overnight run beside an interactive session died with "Firefox is already running,
  // but is not responding", about a browser the caller never started and cannot go and close.
  //
  // The lock is held here deliberately rather than raced for, so this either proves the fallback or
  // fails; a test that depends on winning a race proves nothing on the run where it loses.
  const engine = (process.env.TB_BROWSER || "chromium").toLowerCase();
  if (engine !== "firefox") return t.skip("only Firefox refuses a profile that is already open");
  const { firefox } = await import("playwright");
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const base = join(mkdtempSync(join(tmpdir(), "tb-lock-")), "p");
  // session() appends the engine name for a non-Chromium profile, so this is the directory it wants.
  const held = await firefox.launchPersistentContext(`${base}-firefox`, { headless: true });
  try {
    const mod = pathToFileURL(join(import.meta.dirname, "..", "src", "browser.mjs")).href;
    const script = `const b = await import(${JSON.stringify(mod)});
      await b.open("about:blank");
      process.stdout.write("OPENED");
      await b.close();`;
    const { spawn } = await import("node:child_process");
    const proc = spawn(process.execPath, ["--input-type=module", "-e", script],
      { env: { ...process.env, TB_PROFILE: base, TB_BROWSER: "firefox" } });
    let out = "", err = "";
    proc.stdout.on("data", (d) => (out += d));
    proc.stderr.on("data", (d) => (err += d));
    const code = await new Promise((r) => proc.on("close", r));
    assert.equal(code, 0, `a locked profile killed the session instead of being worked around:\n${err.slice(0, 500)}`);
    assert.match(out, /OPENED/, "the page never opened");
    assert.match(err, /another process has it open/i,
      `it worked around the lock without saying so — a separate profile has different logins:\n${err.slice(0, 400)}`);
  } finally {
    await held.close().catch(() => {});
  }
});
