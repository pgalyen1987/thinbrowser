// Controls inside an open shadow root. `collect` gathered elements with querySelectorAll, which
// does NOT descend into shadow roots, so on any site built from web components the interactive
// controls were missing from the snapshot entirely: no ref, not listed, invisible to the agent.
// Playwright's role and CSS engines DO pierce an open shadow root, so the click was reachable all
// along — the agent just had no way to know the control was there, which is the whole job.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

process.env.TB_EPHEMERAL = "1";
const b = await import("../src/browser.mjs");
const page = (name) => pathToFileURL(join(import.meta.dirname, "fixtures", name)).href;
after(() => b.close());

test("controls inside an open shadow root are in the snapshot, with refs", async () => {
  const s = await b.open(page("shadow.html"));
  assert.match(s, /"Light button"/, "the light-DOM control should be listed");
  assert.match(s, /\[e\d+\] button "Run in shadow"/,
    "a button inside a web component's open shadow root is missing from the snapshot");
  assert.match(s, /\[e\d+\] textbox "Code"/,
    "a field inside the open shadow root is missing from the snapshot");
});

test("a shadow-root control can be clicked by the ref the snapshot gave it", async () => {
  const s = await b.snapshot({ find: "Run in shadow" });
  const ref = s.match(/\[(e\d+)\] button "Run in shadow"/)?.[1];
  assert.ok(ref, "no ref was assigned to the shadow-root button");
  assert.match(await b.click(ref), /clicked/);
  assert.equal(await b.js("document.getElementById('msg').textContent"), "shadow button clicked");
});

test("a field inside the shadow root takes text", async () => {
  assert.match(await b.fill('textbox "Code"', "A1B2"), /filled/);
  assert.equal(
    await b.js("document.querySelector('my-panel').shadowRoot.querySelector('input[name=code]').value"),
    "A1B2");
});

test("clicking a control inside a web component does not hide the component", async () => {
  // THE REGRESSION THIS PINS, and it is the nastier half of the shadow-DOM gap. elementFromPoint
  // returns the shadow HOST for a point over shadow content, and host.contains(itsOwnShadowChild)
  // is false, so clearPath took the host for an overlay sitting on the target and set
  // visibility:hidden on it — hiding the button it was about to press. The click still reported
  // success, because the DOM-click fallback works on a hidden element, so nothing looked wrong
  // until the NEXT call found an invisible component and timed out on it.
  await b.open(page("shadow.html"));
  const ref = (await b.snapshot({ find: "Run in shadow" })).match(/\[(e\d+)\] button "Run in shadow"/)[1];
  const out = await b.click(ref);
  assert.doesNotMatch(out, /hid an overlay/, "the shadow host was mistaken for an overlay");
  assert.equal(await b.js("document.querySelector('my-panel').dataset.abHidden ?? 'none'"), "none");
  assert.equal(await b.js("getComputedStyle(document.querySelector('my-panel')).visibility"), "visible");
});

test("a closed shadow root is an inherent limit, and is not pretended away", async () => {
  // Nothing can pierce a closed root — not Playwright, not querySelectorAll, not this fix. The
  // contract is "open shadow roots", and this locks that in so a future change cannot quietly
  // claim more than it delivers.
  await b.js(`(() => {
    const h = document.createElement("div");
    h.id = "closedhost";
    document.body.appendChild(h);
    h.attachShadow({ mode: "closed" }).innerHTML = '<button>Hidden away</button>';
  })()`);
  const s = await b.snapshot({});
  assert.doesNotMatch(s, /Hidden away/, "a closed shadow root must not appear to be readable");
});

test("a consent bar that IS a web component gets its button pressed, not hidden", async () => {
  // THE DEFECT THIS PINS. The dismiss search used layer.querySelectorAll, which cannot see into
  // the host's own shadow root, so the Accept button the site provided was never found and the bar
  // was merely hidden. Hiding clears the path, so nothing looked broken — but the consent was
  // never given, leaving the site free to serve the bar again on the next navigation and the run
  // hiding a fresh copy on every page.
  await b.open(page("shadow-cookiebar.html"));
  const out = await b.click('button "Continue"');
  assert.match(out, /pressed .*Accept all.* on an overlay/i,
    "the dismiss button inside the bar's own shadow root was not found");
  assert.doesNotMatch(out, /hid an overlay/, "the bar was hidden instead of dismissed");
  assert.match(await b.js("document.getElementById('msg').textContent"), /consent given/);
});

test("a control two shadow roots deep is still reached", async () => {
  // The recursion handles nesting in both the snapshot walker and the dismiss search, but nothing
  // covered it, so this is the assertion rather than the assumption.
  await b.open(page("shadow.html"));
  await b.js(`(() => {
    const outer = document.createElement("div");
    document.body.appendChild(outer);
    const o = outer.attachShadow({ mode: "open" });
    const inner = document.createElement("div");
    o.appendChild(inner);
    inner.attachShadow({ mode: "open" }).innerHTML = '<button>Two deep</button>';
  })()`);
  const s = await b.snapshot({ find: "Two deep" });
  assert.match(s, /\[e\d+\] button "Two deep"/, "recursion did not reach a nested open shadow root");
});
