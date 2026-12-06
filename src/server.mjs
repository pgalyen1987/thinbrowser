#!/usr/bin/env node
// thinbrowser: an MCP server that drives Chromium for an agent. Every answer is a compact snapshot
// or a sentence about what happened, never a whole-page accessibility dump.
//
//   claude mcp add thinbrowser -- node ~/thinbrowser/src/server.mjs
//
// TB_HEADED=1 shows the window; TB_EPHEMERAL=1 skips the saved profile (~/.cache/thinbrowser).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as b from "./browser.mjs";
import { readFileSync } from "node:fs";

// The version comes from package.json rather than a string typed here, which had already drifted a
// release behind by the time anyone noticed.
const pkgPath = new URL("../package.json", import.meta.url);
const readVersion = () => { try { return JSON.parse(readFileSync(pkgPath, "utf8")).version; } catch { return null; } };

// AN MCP SERVER OUTLIVES ITS OWN SOURCE, and that is worth saying out loud because it cost us a
// whole session. The client starts this process once and keeps it; upgrading the package rewrites
// the files on disk but the running process keeps the modules it imported at startup. So an agent
// goes on calling code from before the upgrade, gets the old behaviour, and nothing anywhere says
// so -- found by dogfooding, where a server started three hours before the diff feature landed
// answered every action with a full snapshot and looked like a bug in the feature.
//
// Detecting it is cheap: the version imported at startup is frozen in this process, while
// package.json on disk moves with the upgrade. If they differ, this process is stale.
// Checked on every call, not on a timer: reading one small JSON file is nothing beside the browser
// round trip each of these tools already makes, and a cache here only bought a slower test.
const LOADED = readVersion();
function staleness() {
  const onDisk = readVersion();
  return onDisk && LOADED && onDisk !== LOADED
    ? `note: this server is running thinbrowser ${LOADED} but ${onDisk} is installed — restart your MCP client to pick it up.\n\n`
    : "";
}

const server = new McpServer({ name: "thinbrowser", version: LOADED ?? "0.0.0" });
const text = (s) => ({ content: [{ type: "text", text: String(s) }] });
// Every call gets a ceiling. On 2026-09-29 one call hung with no response and ate a 50-minute
// unattended block; an error the caller can act on beats silence. TB_CALL_TIMEOUT (seconds) overrides.
const CALL_TIMEOUT_MS = (Number(process.env.TB_CALL_TIMEOUT) || 120) * 1000;
// A TOOL WHOSE JOB IS TO WAIT GETS ITS WAIT ON TOP. solve gives a person 180s by default to clear a
// challenge, and the flat 120s ceiling cut every default solve off with "the page may be stuck"
// while the window was still open in front of them (measured 2026-10-05). wait and downloads take
// a seconds argument too, so any of the three may run as long as it was asked to, plus a margin.
const withCeiling = (p, ms = CALL_TIMEOUT_MS) => {
  let timer;
  const ceiling = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no response after ${Math.round(ms / 1000)}s - the page may be stuck; check tabs, or open the URL again`)), ms);
  });
  return Promise.race([p, ceiling]).finally(() => clearTimeout(timer));
};
const waitsFor = (seconds) => Math.max(CALL_TIMEOUT_MS, (Number(seconds) || 0) * 1000 + 60000);
const safe = (fn, ceiling = () => CALL_TIMEOUT_MS) => async (args) => {
  try { return text(staleness() + (await withCeiling(Promise.resolve().then(() => fn(args || {})), ceiling(args || {})))); } catch (e) { return { ...text(`error: ${String(e.message || e).split("\n")[0]}`), isError: true }; }
};
const target = z.string().describe('A ref from a snapshot ("e12") or a description: \'button "Next"\', \'link Pricing\', a field label, or visible text');

server.registerTool("open", {
  description: "Go to a URL and return a compact snapshot: headings, forms and interactive elements with refs (e1, e2...), then a short run of the page text. Flags login pages and overlays.",
  inputSchema: { url: z.string() },
}, safe(({ url }) => b.open(url)));

server.registerTool("snapshot", {
  description: "The current page as a compact snapshot. Narrow it with find (text to match in labels) or scope (a ref or CSS selector); limit caps the elements (default 60).",
  inputSchema: { find: z.string().optional(), scope: z.string().optional(), limit: z.number().int().optional(), withText: z.boolean().optional() },
}, safe((o) => b.snapshot(o)));

server.registerTool("click", {
  description: "Click an element. Scrolls to it, and if an overlay (cookie bar, chat widget, sticky footer) covers it, dismisses or hides that first and says so. Returns what changed and a fresh snapshot.",
  inputSchema: { target, snap: z.boolean().optional().describe("include the snapshot after (default true)"), confirm: z.boolean().optional().describe("accept an \"are you sure?\" confirm this click raises (dismissed by default)") },
}, safe(({ target: t, snap, confirm }) => b.click(t, { snap: snap !== false, confirm })));

server.registerTool("fill", {
  description: "Type into a field, or fill a whole form in ONE call with `fields`. Prefer `fields` for anything with more than one input: six separate calls cost six round-trips, and the round-trip is the slow part, not the typing. submit presses Enter after the last field.",
  inputSchema: {
    target: target.optional(),
    value: z.string().optional(),
    fields: z.array(z.object({
      target: z.string().describe("a ref like e12, or a description like 'textbox \"Email\"'"),
      value: z.string(),
    })).optional().describe("fill many fields in one call, in order"),
    submit: z.boolean().optional(),
  },
}, safe(({ target: t, value, submit, fields }) => b.fill(t, value, { submit, fields })));

server.registerTool("fill_secret", {
  description: "Type a credential into a field by its NAME in the credentials file (TB_CREDS; default ~/.config/rebel-studios/creds.env), e.g. STRIPE_SECRET_KEY. The value never appears in this conversation: snapshots and inspect show the field as (secret), and screenshots mask it.",
  inputSchema: { target, key: z.string() },
}, safe(({ target: t, key }) => b.fillSecret(t, key)));

server.registerTool("type", {
  description: "Type into a field with REAL per-key keystrokes (keydown/keypress/input/keyup) -- for the fields `fill` can't satisfy: masked inputs, boxes that react only to keypresses, and submit buttons that stay disabled until they see genuine typing. Clears the field first unless clear:false; submit presses Enter after. Slower than `fill` (events per character), so reach for it only when `fill` leaves the field or its button unresponsive.",
  inputSchema: { target, text: z.string(), submit: z.boolean().optional(), clear: z.boolean().optional().describe("clear the field before typing (default true)"), delay: z.number().optional().describe("ms between keystrokes (default 25)") },
}, safe(({ target: t, text, submit, clear, delay }) => b.type(t, text, { submit, clear, delay })));


server.registerTool("select", {
  description: "Pick an option in a select, by its visible label (or value).",
  inputSchema: { target, option: z.string() },
}, safe(({ target: t, option }) => b.select(t, option)));

server.registerTool("upload", {
  description: "Attach local file(s) to a file input, or to an Upload button that opens a file chooser.",
  inputSchema: { target, paths: z.array(z.string()).min(1) },
}, safe(({ target: t, paths }) => b.upload(t, paths)));

server.registerTool("press", {
  description: "Press a key on the page (Enter, Escape, Tab, ArrowDown, Control+A...).",
  inputSchema: { key: z.string() },
}, safe(({ key }) => b.press(key)));

server.registerTool("wait", {
  description: "Wait for an element or text to appear (or with gone, to disappear). If it times out, says whether the page is still loading or has gone idle without it, so absent and slow are never confused.",
  inputSchema: { target, gone: z.boolean().optional(), seconds: z.number().optional() },
}, safe(({ target: t, gone, seconds }) => b.wait(t, { gone, timeout: (seconds || 10) * 1000 }), ({ seconds }) => waitsFor(seconds)));

// Several actions in one call: the round-trip, not the browser, is what makes a flow slow.
const step = z.object({
  do: z.enum(["open", "click", "fill", "fill_secret", "type", "select", "upload", "press", "wait", "next", "back", "tabs", "js", "read", "snapshot"]),
  url: z.string().optional(), target: z.string().optional(), value: z.string().optional(),
  fields: z.array(z.object({ target: z.string(), value: z.string() })).optional(), submit: z.boolean().optional(),
  key: z.string().optional().describe("press: the key; fill_secret: the credential's name"),
  text: z.string().optional(), clear: z.boolean().optional(), delay: z.number().optional(),
  option: z.string().optional(), paths: z.array(z.string()).optional(), confirm: z.boolean().optional(),
  seconds: z.number().optional(), gone: z.boolean().optional(), to: z.string().optional(),
  code: z.string().optional(), find: z.string().optional(), scope: z.string().optional(),
  limit: z.number().int().optional(), chars: z.number().optional(),
});
server.registerTool("steps", {
  description: "Run several actions in ONE call, in order, e.g. open, fill, select, next, wait, read. Each step takes the same arguments as its own tool. Stops at the first step that fails and names it, so a half-done flow is never reported as done. Returns one line per step (read, js and snapshot steps keep their full answer) and the final page's snapshot.",
  inputSchema: { steps: z.array(step).min(1).max(40), snap: z.boolean().optional().describe("end with a snapshot of the final page (default true)") },
}, safe(({ steps: list, snap }) => b.steps(list, { snap: snap !== false }),
  ({ steps: list }) => waitsFor((list || []).reduce((sum, s) => sum + (s.seconds || 10) + 20, 0))));

server.registerTool("next", {
  description: "Press the page's forward button (Next, Continue, Submit, Done...), preferring one inside a form or dialog. For wizards. Lists the page's buttons if there is none.",
  inputSchema: {},
}, safe(() => b.next()));

server.registerTool("back", {
  description: "Go back one page in history and return a fresh snapshot of where you land.",
  inputSchema: {},
}, safe(() => b.back()));

// The image comes back INLINE, so looking at a page is one call rather than screenshot-then-read.
// `path` is optional now: most looks want to see, not to keep a file.
server.registerTool("screenshot", {
  description: "See the page: returns the image itself. full: the whole scroll height. path: also save it to a file (optional).",
  inputSchema: { path: z.string().optional(), full: z.boolean().optional() },
}, async ({ path, full } = {}) => {
  try {
    // The ceiling every other tool has; this one was written by hand and had been left out of it.
    const r = await withCeiling(b.screenshot(path, { full }));
    return { content: [{ type: "image", data: r.image, mimeType: r.mime }, { type: "text", text: staleness() + r.note }] };
  } catch (e) {
    return { ...text(`error: ${String(e.message || e).split("\n")[0]}`), isError: true };
  }
});

server.registerTool("console", {
  description: "The browser console for the current page: errors, warnings, uncaught exceptions. level: \"error\" for errors only, or a substring to match.",
  inputSchema: { level: z.string().optional(), limit: z.number().int().optional() },
}, safe((o) => b.consoleMessages(o)));

server.registerTool("network", {
  description: "The network log for the current page. failed: only failures and 4xx/5xx. thirdParty: only requests leaving the page's own domain (how you catch a tracker the page does not mention). match: a substring of the URL.",
  inputSchema: { failed: z.boolean().optional(), thirdParty: z.boolean().optional(), match: z.string().optional(), limit: z.number().int().optional() },
}, safe((o) => b.network(o)));

server.registerTool("inspect", {
  description: "DevTools Elements for one element: its box, the computed styles that decide whether it's visible and clickable, its attributes, and whether something is on top of it (why a click may miss). target is a ref (e12) or a description.",
  inputSchema: { target },
}, safe(({ target }) => b.inspect(target)));

server.registerTool("metrics", {
  description: "DevTools Performance for the current page: TTFB, FCP, LCP, DOMContentLoaded, load, CLS, request count and KB transferred. Web Vitals are captured live from navigation.",
  inputSchema: {},
}, safe(() => b.metrics()));

server.registerTool("request", {
  description: "The repeater: send an HTTP request (method, url, headers, body) using the browser's current session and cookies, and return the raw response — status, headers, body. Replay or tweak a request and read exactly what the server returns, without going through the DOM. For endpoints you are authorised to test.",
  inputSchema: { url: z.string(), method: z.string().optional(), headers: z.record(z.string()).optional(), body: z.string().optional() },
}, safe(({ url, method, headers, body }) => b.request(method, url, { headers, body })));

server.registerTool("cdp", {
  description: "Raw Chrome DevTools Protocol: send any CDP method with its params and get the raw JSON result -- the escape hatch to everything DevTools does that the curated tools (inspect, metrics, console, network, request) don't. Examples: Network.enable, DOM.getDocument, CSS.getComputedStyleForNode, Emulation.setGeolocationOverride, Accessibility.getFullAXTree, Runtime.evaluate. The session is per-page and persistent, so a domain you enable stays enabled. Chromium only; command/response (it does not stream CDP events -- use network/console for those). For pages you are authorised to test.",
  inputSchema: { method: z.string(), params: z.record(z.any()).optional() },
}, safe(({ method, params }) => b.cdp(method, params || {})));


server.registerTool("solve", {
  description: "A bot wall is blocking the page: reopen it in a VISIBLE window so the person at the keyboard can clear the challenge themselves, then carry on. The profile is persistent, so later runs go straight through. This does not defeat or spoof anything — it asks the human who is already there.",
  inputSchema: { seconds: z.number().optional().describe("how long to wait for them (default 180)") },
}, safe((o) => b.solve(o || {}), ({ seconds }) => waitsFor(seconds ?? 180)));

server.registerTool("tabs", {
  description: "List the open tabs, or switch to one with `to` (an index, or a substring of its URL), or close one with `shut`. A link that opens a tab is followed; this is how you get back.",
  inputSchema: { to: z.string().optional(), shut: z.string().optional() },
}, safe((o) => b.tabs(o || {})));

server.registerTool("downloads", {
  description: "Files the page has downloaded this session, saved to disk with their paths. A download is discarded by the browser unless something asks for it, so without this a click on Export appears to do nothing. waitSeconds waits for one to arrive, since a download lands after the click returns.",
  inputSchema: { waitSeconds: z.number().optional() },
}, safe((o) => b.downloads(o || {}), ({ waitSeconds }) => waitsFor(waitSeconds)));

server.registerTool("read", {
  description: "The page as prose, with the navigation and furniture stripped: for when the answer is in the writing rather than the controls. Long pages come in slices; `find` jumps to the slice containing a phrase. Use snapshot when you need to act on the page, this when you need to read it.",
  inputSchema: { chars: z.number().optional(), slice: z.number().optional(), find: z.string().optional() },
}, safe((o) => b.read(o || {})));

server.registerTool("js", {
  description: "Evaluate a JavaScript expression in the page and return the result (trimmed). The escape hatch.",
  inputSchema: { code: z.string() },
}, safe(({ code }) => b.js(code)));

server.registerTool("close", {
  description: "Close the browser. The saved profile stays, so a login made earlier survives to the next session.",
  inputSchema: {},
}, safe(async () => { await b.close(); return "closed"; }));

await server.connect(new StdioServerTransport());
