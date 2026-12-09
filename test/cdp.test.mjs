// Attaching to a browser this tool did not launch.
//
// WHY THIS DESERVES ITS OWN FILE. TB_CDP is the answer to every site that will not accept an
// automated browser — Play Console, Google Groups, anything behind Cloudflare's strict mode — so it
// is the most load-bearing thing here, and it shipped with no test at all because it was built
// last. That is backwards.
//
// It launches a real browser with a debugging port the way a person would, attaches to it, drives
// it, and then checks the part that matters most: that closing DETACHES rather than shutting down a
// browser that was never ours to close.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const PORT = 9411; // not 9224: a test must never collide with the owner's own attached session
const fixture = pathToFileURL(join(import.meta.dirname, "fixtures", "form.html")).href;

let theirBrowser, theirPage, ab;
let skip = false;

before(async () => {
  // CDP is a CHROMIUM protocol — this file tests attaching, not the engine under test, so it needs
  // a Chromium however TB_BROWSER is set. Where there is not one, skip loudly rather than fail:
  // four red tests about a missing binary look exactly like a broken feature.
  try {
    theirBrowser = await chromium.launch({ args: [`--remote-debugging-port=${PORT}`] });
  } catch (e) {
    console.log(`# SKIP cdp tests: no Chromium available (${String(e.message).split("\n")[0].slice(0, 80)})`);
    skip = true;
    return;
  }
  theirPage = await theirBrowser.newPage();
  await theirPage.goto(fixture);   // a tab of "theirs", open before we arrive
  process.env.TB_CDP = String(PORT);
  delete process.env.TB_EPHEMERAL; // attaching ignores it, but keep the intent explicit
  // AND SAY SO TO THE MODULE. The comment above has always claimed this file needs a Chromium
  // however TB_BROWSER is set, but browser.mjs reads TB_BROWSER once at import -- so on the
  // firefox job every test here launched Firefox, declined to attach (correctly: CDP is a Chromium
  // protocol) and failed. Seven red tests about attaching, on a run where attaching was never
  // attempted. The engine under test is not the subject of this file.
  process.env.TB_BROWSER = "chromium";
  ab = await import("../src/browser.mjs");
});

after(async () => {
  delete process.env.TB_CDP;
  await theirBrowser?.close().catch(() => {});
});

test("attaches to a running browser and can drive it", async (t) => {
  if (skip) return t.skip("no Chromium available");
  const snap = await ab.open(fixture);
  assert.match(snap, /form "Login":/);
  assert.match(snap, /\[e\d+\]/);
  assert.match(await ab.fill("Email", "pat@example.com"), /filled/i);
});

test("opens its OWN page and never navigates the one that was already there", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // Navigating someone's tab out from under them loses whatever they were doing, which is the one
  // thing that would make this feature unusable.
  //
  // Asked through a FRESH CDP connection, not through theirBrowser: the object that launched the
  // browser keeps its own view and cannot see pages created over a separate connection, so
  // checking it reports one page and looks like a bug in the tool. It was a bug in this test.
  const view = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  try {
    const pages = view.contexts()[0].pages();
    assert.ok(pages.length >= 2, `expected our page alongside theirs, saw ${pages.length}`);
    assert.ok(pages.some((p) => p.url().endsWith("form.html")), "their tab is gone");
  } finally {
    await view.close();
  }
  // And theirs is still where they left it.
  assert.match(theirPage.url(), /form\.html$/);
});

test("one tab that has stopped answering does not hang the tab list", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // In the owner's real Chrome a background tab (Search Console) was frozen: the browser still
  // showed its title, but its renderer never answered, and `tabs` waited on it until the 120s
  // call ceiling - twice in one night. A renderer spinning forever is the same silence.
  const stuck = await theirBrowser.newPage();
  await stuck.goto("data:text/html,<title>Stuck tab</title><p>spinning</p>");
  // Our connection has to have picked the tab up first (under load it can lag), or the tab is
  // simply not listed and the test proves nothing.
  for (let i = 0; i < 50 && !/Stuck tab/.test(await ab.tabs()); i++) await new Promise((r) => setTimeout(r, 100));
  await stuck.evaluate(() => { setTimeout(() => { for (;;) {} }, 0); });
  try {
    let timer;
    const list = await Promise.race([
      ab.tabs(),
      new Promise((r) => { timer = setTimeout(() => r("TIMED OUT"), 15000); }),
    ]).finally(() => clearTimeout(timer));
    assert.notEqual(list, "TIMED OUT", "tabs() hung on a tab that does not answer");
    assert.match(list, /form\.html/, "the tabs that do answer are missing");
    // Named from the browser's own record, so a caller can tell which tab it is.
    assert.match(list, /Stuck tab \[not responding[^\]]*\] — data:text\/html/);
  } finally {
    await stuck.close().catch(() => {});
  }
});

test("a tab someone else opens is left alone; a popup from our own page is followed", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // Every connection to a Chrome hears about every new tab. Adopting them all meant a second agent
  // (or the person) opening a tab swung us onto it, and our next open() navigated THEIR tab.
  await ab.open(fixture);
  const view = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const theirs = await view.contexts()[0].newPage();   // another process attached to the same Chrome
  await theirs.goto("data:text/html,<title>Another agent</title><p>mid-task</p>");
  await new Promise((r) => setTimeout(r, 500));        // let the new-tab event land
  try {
    await ab.open(fixture + "?ours");
    assert.match(theirs.url(), /^data:text\/html/, `our open() navigated their tab to ${theirs.url()}`);
    assert.match(await ab.js("location.search"), /ours/);

    // The half that must keep working: a tab our page opens is ours to follow.
    await ab.js("(window.open(location.href.replace('form.html', 'links.html')), 'opened')");
    await new Promise((r) => setTimeout(r, 500));
    assert.match(await ab.tabs(), /^\d+ \* .*links\.html/m, "a popup from our own page was not followed");
    await ab.tabs({ shut: "links.html" });
  } finally {
    await theirs.close().catch(() => {});
    await view.close().catch(() => {});
  }
});

test("close DETACHES, leaving their browser and their tab alive", async (t) => {
  if (skip) return t.skip("no Chromium available");
  await ab.close();
  assert.equal(theirBrowser.isConnected(), true, "closing detached us but killed their browser");
  const left = theirBrowser.contexts()[0].pages();
  assert.ok(left.length >= 1, "their tab went with us");
  assert.match(left[0].url(), /form\.html$/);
});

test("a dead endpoint fails in words a caller can act on", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // The common way to get this wrong is to forget the flag on the browser, so the failure has to
  // name the endpoint rather than arrive as a bare stack trace.
  //
  // TB_CDP is read once at module load, so changing it here would not take effect — the honest
  // check is against the function that does the connecting.
  const { chromium: pw } = await import("playwright");
  const err = await pw.connectOverCDP("http://127.0.0.1:9499").then(() => null, (e) => e.message);
  assert.ok(err, "connecting to a dead port unexpectedly succeeded");
  assert.match(err, /9499|ECONNREFUSED|connect/i);
});

test("TB_CDP with a non-Chromium engine drives that engine, and says why", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // Old: connectOverCDP speaks Chromium's protocol, but the attach ran whatever TB_BROWSER asked
  // for. With TB_BROWSER=firefox and TB_CDP both set it attached to the Chromium answering the
  // port, so a caller who asked for Firefox silently drove Chrome and was never told — and the
  // fallback advice ("start Chrome with --remote-debugging-port") can never help a Firefox run.
  // Asking for one engine and getting another is worse than not attaching at all.
  //
  // Both consts are read once at module load, so this has to be a fresh process.
  const mod = pathToFileURL(join(import.meta.dirname, "..", "src", "browser.mjs")).href;
  const script = `const b = await import(${JSON.stringify(mod)});
    await b.open(${JSON.stringify(fixture)});
    process.stdout.write(await b.js("navigator.userAgent"));
    await b.close();`;
  const { spawn } = await import("node:child_process");
  const proc = spawn(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, TB_BROWSER: "firefox", TB_CDP: String(PORT), TB_EPHEMERAL: "1" },
  });
  let out = "", err = "";
  proc.stdout.on("data", (d) => (out += d));
  proc.stderr.on("data", (d) => (err += d));
  const code = await new Promise((r) => proc.on("close", r));
  if (/Executable doesn't exist|playwright install/i.test(err)) return t.skip("no Playwright Firefox installed");
  assert.equal(code, 0, `the run failed:\n${err.slice(0, 400)}`);
  // The engine that was asked for is the engine that ran.
  assert.match(out, /Firefox\//, `TB_BROWSER=firefox drove something else: ${out.slice(0, 120)}`);
  assert.doesNotMatch(out, /Chrome\/|Chromium/, `it attached to the Chromium on ${PORT}: ${out.slice(0, 120)}`);
  // And it said so, without the Chrome-only advice that cannot apply here.
  assert.match(err, /TB_CDP cannot attach with TB_BROWSER=firefox/, `no explanation was given:\n${err.slice(0, 400)}`);
  assert.doesNotMatch(err, /Start Chrome with/, "it gave Chrome advice for a Firefox run");
});

test("a blank tab another process just opened is never taken", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // Measured in the owner's Chrome on 2026-09-30 07:25: the main session opened a tab for a Gmail
  // search, and in the moment before its goto that tab was still about:blank. An overnight block's
  // first open() took it as a blank tab "nobody is using", both navigated it, and from then on the
  // block drove the Gmail tab and its close() would have shut it. Every process that opens a tab
  // holds a blank one for a moment, so blank says nothing about whose a tab is.
  await ab.close();
  const view = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const theirNew = await view.contexts()[0].newPage(); // another agent, between newPage() and its goto
  try {
    await ab.open(fixture + "?ours");
    assert.equal(theirNew.url(), "about:blank", `our open() took their new tab and navigated it to ${theirNew.url()}`);
    assert.match(await ab.js("location.search"), /ours/);
    assert.doesNotMatch(await ab.tabs(), /^\d+ \* .* — about:blank$/m, "their blank tab is marked as ours");
    await ab.close();
    await new Promise((r) => setTimeout(r, 300));       // let a close event land, if there was one
    assert.equal(theirNew.isClosed(), false, "close() shut their new tab");
  } finally {
    await theirNew.close().catch(() => {});
    await view.close().catch(() => {});
  }
});

test("shutting our tab never hands us one of theirs", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // Measured in the owner's Chrome on 2026-09-30: an overnight block shut its own itch tab and the
  // list came back with the owner's Chrome Web Store tab marked "*". The next open() would have
  // navigated it and close() would have shut it.
  await ab.open(fixture + "?mine");
  const list = await ab.tabs({ shut: "?mine" });
  assert.doesNotMatch(list, /^\d+ \* .*form\.html$/m, `their tab became the one being driven:\n${list}`);
  // With no tab of ours, a tab someone opens now has no opener, and neither do we: it must not be
  // mistaken for a popup of ours.
  const view = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const another = await view.contexts()[0].newPage();
  await another.goto("data:text/html,<title>Another agent</title><p>mid-task</p>");
  await new Promise((r) => setTimeout(r, 500));        // let the new-tab event land
  try {
    await ab.open(fixture + "?next");
    assert.match(theirPage.url(), /form\.html$/, `our open() navigated their tab to ${theirPage.url()}`);
    assert.match(another.url(), /^data:text\/html/, `our open() navigated another agent's new tab to ${another.url()}`);
    assert.match(await ab.js("location.search"), /next/);
  } finally {
    await another.close().catch(() => {});
    await view.close().catch(() => {});
  }
});

test("a tab of ours closed by someone else is replaced by a new one of ours", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // The person (or the site) can close our tab too. The old fallback took the first live tab in
  // the browser, which in a real Chrome is someone else's.
  await ab.open(fixture + "?mine");
  const view = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  try {
    const ours = view.contexts()[0].pages().find((p) => p.url().includes("?mine"));
    assert.ok(ours, "could not find our own tab to close");
    await ours.close();
  } finally {
    await view.close().catch(() => {});
  }
  await new Promise((r) => setTimeout(r, 300));        // let the close event land
  await ab.open(fixture + "?reopened");
  assert.match(theirPage.url(), /form\.html$/, `our open() navigated their tab to ${theirPage.url()}`);
  assert.match(await ab.js("location.search"), /reopened/);
});

test("shut refuses a tab of theirs", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // Found by an agent on 2026-10-14: close() spared their tabs, but tabs({ shut }) closed any tab by
  // number, so one wrong index could close the owner's tab with an unposted draft in it.
  await ab.open(fixture + "?ours-shut");
  const row = (await ab.tabs()).split("\n").find((l) => /form\.html$/.test(l));
  assert.ok(row, "their tab is not in the list");
  const reply = await ab.tabs({ shut: row.match(/^\d+/)[0] });
  assert.equal(theirPage.isClosed(), false, "shut closed their tab");
  assert.match(reply, /not ours to close/, `shut gave no refusal:\n${reply.slice(0, 200)}`);
  const ours = (await ab.tabs()).split("\n").find((l) => /\?ours-shut$/.test(l));
  assert.ok(ours, "our own tab went missing");
  assert.match(await ab.tabs({ shut: ours.match(/^\d+/)[0] }), /closed it/, "shut refused our own tab");
});

test("close leaves a tab of theirs open even after we switched to it", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // Switching to their tab (to read it) is allowed; closing the session must not take it with us.
  await ab.open(fixture + "?mine");
  const row = (await ab.tabs()).split("\n").find((l) => /form\.html$/.test(l));
  assert.ok(row, "their tab is not in the list");
  const switched = await ab.tabs({ to: row.match(/^\d+/)[0] });
  await ab.close();
  assert.equal(theirPage.isClosed(), false, "close() shut their tab");
  const view = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  try {
    const left = view.contexts()[0].pages().map((p) => p.url());
    assert.ok(!left.some((u) => u.includes("?mine")), `close() left our own tab behind: ${left.join(", ")}`);
  } finally {
    await view.close().catch(() => {});
  }
  assert.match(switched, /not ours/, `switching to their tab gave no warning:\n${switched.slice(0, 200)}`);
});

test("a tab opened from one of theirs is not adopted, even while we are looking at it", async (t) => {
  if (skip) return t.skip("no Chromium available");
  // `tabs to` lets us read their tab. A tab that theirs then opens (a compose window, a sign-in
  // popup) is theirs too, and following it meant our next open() navigated it and close() shut it.
  await ab.open(fixture + "?mine");
  const row = (await ab.tabs()).split("\n").find((l) => /form\.html$/.test(l));
  assert.ok(row, "their tab is not in the list");
  await ab.tabs({ to: row.match(/^\d+/)[0] });
  const [popup] = await Promise.all([
    theirPage.waitForEvent("popup"),
    theirPage.evaluate(() => { window.open(location.href.replace("form.html", "links.html") + "?theirs"); }),
  ]);
  await new Promise((r) => setTimeout(r, 500));        // let the new-tab event land
  try {
    const list = await ab.tabs();
    assert.doesNotMatch(list, /^\d+ \* .*\?theirs$/m, `a tab their tab opened became the one being driven:\n${list}`);
    await ab.close();
    await new Promise((r) => setTimeout(r, 300));      // let a close event land, if there was one
    assert.equal(popup.isClosed(), false, "close() shut a tab their tab opened");
  } finally {
    await popup.close().catch(() => {});
  }
});
