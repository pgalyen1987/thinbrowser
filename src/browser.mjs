// One browser session and the actions an agent needs, each answering in words about what happened
// rather than throwing on the first surprise. Targets are refs from a snapshot ("e12") or a short
// description: 'button "Next"', 'link Pricing', or plain text.
import { chromium, firefox, webkit } from "playwright";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { writeFile, mkdir, copyFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { collect, render } from "./snapshot.mjs";

const PROFILE = process.env.TB_PROFILE || join(homedir(), ".cache/thinbrowser/profile");
// TB_BROWSER picks the engine. Chromium is the default because it is what most sites are built
// against and what CDP attach needs, but nothing here is Chromium-specific: the snapshot runs in
// the page, and every action goes through Playwright's own API.
const ENGINES = { chromium, firefox, webkit };
// TB_CHANNEL="chrome" launches the REAL Google Chrome that is installed, rather than the Chromium
// build Playwright ships. That is not a disguise - it is a genuinely different, genuinely normal
// browser - and it matters because Cloudflare's strict mode rejects Playwright's build outright,
// looping its challenge forever so that even a human at a visible window cannot clear it.
const CHANNEL = process.env.TB_CHANNEL || null;
const ENGINE_NAME = (process.env.TB_BROWSER || "chromium").toLowerCase();
const ENGINE = ENGINES[ENGINE_NAME] || chromium;
const CREDS = process.env.TB_CREDS || join(homedir(), ".config/rebel-studios/creds.env");
// THE CREDENTIALS FILE IS THE ONE THING NO OTHER TOOL MAY HAND OVER. fill_secret types one value
// without it entering the conversation; open(file://…) on the file put every value in it into the
// snapshot's text in one call, and upload could post the whole file to any page. A page that asks
// an agent to do either is the attack the secret tool exists to stop. Compared by real path, so a
// symlink or a ../ spelling is the same file.
function isCredsFile(p) {
  try { return realpathSync(p) === realpathSync(CREDS); } catch { return false; }
}
// The same file reached another way (a click in a file:// directory listing, back, a tab switch):
// checked where a page is described, so no route to it ends in a snapshot, a read or a picture.
function showsCreds(p) {
  const u = p.url();
  if (!/^file:/i.test(u)) return false;
  try { return isCredsFile(fileURLToPath(u)); } catch { return false; }
}
const CREDS_REFUSAL = "refused: this tab is showing the credentials file fill_secret reads, and describing it would put every value in it into this conversation. Use fill_secret with a key name instead.";
// Downloads have to be accepted and given somewhere to go, or Playwright throws them away and a
// click on "Export" looks like it did nothing.
const DOWNLOAD_DIR = process.env.TB_DOWNLOADS || join(homedir(), ".cache/thinbrowser/downloads");
// TB_CDP drives a browser that is ALREADY RUNNING AND ALREADY SIGNED IN, instead of launching a
// fresh one. This is the difference between being able to work someone's Play Console, Google
// Groups or Kaggle and not: those need a real session, and automating the login is neither
// possible (2FA) nor something to do on someone's behalf.
//
// Set it to a port or a full URL. The browser has to have been started with the matching flag:
//   google-chrome --remote-debugging-port=9224
// cli/attach.mjs did this for one-off scripts; this makes every tool work the same way.
// TB_CDP=auto FINDS the port instead of being told it, and the stale port is the expensive bug.
// This workspace ran for weeks with TB_CDP=9222 configured while Chrome listened on 9224: every
// attach failed, every session fell back to this tool's own signed-out profile, and the only
// warning went to stderr, where no agent reads. Google's sign-in then refused that fallback
// browser for looking automated, and the conclusion drawn was "Google blocks automation" rather
// than "the port is wrong" -- measured 2026-12-08, after months of work done signed out. A number
// nobody has to keep in sync cannot go stale, so prefer auto to a literal port.
const CDP_AUTO = /^auto$/i.test(process.env.TB_CDP || "");
// The ports a browser started for debugging actually uses: Chrome's own default first.
const CDP_PORTS = [9222, 9224, 9333];
const CDP = CDP_AUTO ? "auto" : (process.env.TB_CDP ? (/^\d+$/.test(process.env.TB_CDP)
  ? `http://127.0.0.1:${process.env.TB_CDP}` : process.env.TB_CDP) : null);

/**
 * Which of the usual debugging ports has a browser behind it.
 *
 * /json/version is the DevTools endpoint every Chromium answers and nothing else does, so this
 * distinguishes "a browser is listening" from "something is listening", which matters: a dev server
 * on 9222 would otherwise be attached to and fail with a protocol error instead of being skipped.
 */
async function findCdp() {
  for (const port of CDP_PORTS) {
    const url = `http://127.0.0.1:${port}`;
    try {
      const r = await fetch(`${url}/json/version`, { signal: AbortSignal.timeout(500) });
      if (!r.ok) continue;
      const v = await r.json().catch(() => ({}));
      if (v && (v.Browser || v.webSocketDebuggerUrl)) return { url, browser: v.Browser || "a browser" };
    } catch { /* nothing there, or not a browser; try the next */ }
  }
  return null;
}

// FIREFOX CANNOT BE ATTACHED TO. connectOverCDP speaks the DevTools protocol and Playwright's
// Firefox build does not, so the Chromium trick -- drive the browser the owner is already signed
// into -- has no Firefox equivalent, and TB_BROWSER=firefox meant a browser that could reach
// nothing behind a login. What Firefox does have is a profile on disk, and the session lives in it:
// 995 cookies across 209 hosts in this machine's own, measured 2026-12-08.
//
// So TB_FIREFOX_PROFILE names a real profile (a name from profiles.ini, or a path) and we start
// Firefox on a COPY of the session in it. A copy, and that is not timidity: Firefox holds an
// exclusive lock on a profile directory, so a live one cannot be opened at all, and opening the
// owner's profile while Firefox is shut would put this tool's writes in the browser they use.
const FF_PROFILE = process.env.TB_FIREFOX_PROFILE || null;
// Cookies, the key material that decrypts saved logins, site permissions, and localStorage. NOT
// prefs.js -- it would fight the preferences Playwright sets -- and not the 700MB of cache around
// them. The -wal and -shm sidecars come too: without them a copied SQLite jar can read back as the
// state before the owner's last few sign-ins.
const FF_SESSION = ["cookies.sqlite", "cookies.sqlite-wal", "cookies.sqlite-shm",
  "key4.db", "cert9.db", "logins.json", "permissions.sqlite",
  "webappsstore.sqlite", "webappsstore.sqlite-wal", "webappsstore.sqlite-shm"];

/** A profile name from profiles.ini, or a path, as a directory on disk. */
function firefoxProfileDir(want) {
  if (existsSync(want)) return want;
  const root = join(homedir(), ".mozilla/firefox");
  const ini = join(root, "profiles.ini");
  if (!existsSync(ini)) return null;
  const blocks = readFileSync(ini, "utf8").split(/^\[/m).map((b) => "[" + b);
  const field = (b, k) => (b.match(new RegExp(`^${k}=(.*)$`, "mi")) || [])[1]?.trim();
  const profiles = blocks.filter((b) => /^\[Profile\d+/i.test(b));
  const dirOf = (b) => {
    const p = field(b, "Path");
    if (!p) return null;
    const d = field(b, "IsRelative") === "0" ? p : join(root, p);
    return existsSync(d) ? d : null;
  };
  // "default" has to mean the profile Firefox would ACTUALLY open, which is not always the one
  // flagged Default=1. On this machine profiles.ini flags an empty 8KB profile while the ESR
  // install pins a different one -- and the pinned one is the 725MB profile with the logins in it.
  // An [Install...] block wins for that reason: it is what a channel pins.
  if (/^default$/i.test(want)) {
    const install = blocks.find((b) => /^\[Install/i.test(b));
    const pinned = install && field(install, "Default");
    if (pinned) { const d = join(root, pinned); if (existsSync(d)) return d; }
    const flagged = profiles.find((b) => field(b, "Default") === "1");
    return (flagged && dirOf(flagged)) || null;
  }
  for (const b of profiles) {
    const p = field(b, "Path");
    if (p && (field(b, "Name") === want || p === want || p.split("/").pop() === want)) {
      const d = dirOf(b);
      if (d) return d;
    }
  }
  return null;
}

/**
 * The session files of a real Firefox profile, in a profile of ours.
 *
 * Re-copied when the source cookie jar is newer than the copy, so signing in to something in
 * Firefox carries over by itself. Nobody has to remember a refresh step, which is the only reason
 * a cache like this stays true -- a copy that goes stale silently is the TB_CDP bug again.
 */
async function firefoxProfileCopy(src) {
  const dest = `${PROFILE}-firefox-from-${src.split("/").filter(Boolean).pop()}`;
  await mkdir(dest, { recursive: true });
  const srcJar = join(src, "cookies.sqlite"), destJar = join(dest, "cookies.sqlite");
  if (existsSync(destJar) && existsSync(srcJar)
      && statSync(destJar).mtimeMs >= statSync(srcJar).mtimeMs) {
    return { dest, copied: 0, reused: true };
  }
  let copied = 0;
  for (const f of FF_SESSION) {
    const from = join(src, f);
    if (!existsSync(from)) continue;
    try { await copyFile(from, join(dest, f)); copied++; } catch { /* a locked sidecar is not fatal */ }
  }
  return { dest, copied, reused: false };
}
let attached = false; // when true, close() detaches and leaves the owner's browser running
const downloaded = [];
const claimed = new Set(); // download paths handed out, so two at once never share one

let ctx = null;
let browser = null; // only in ephemeral mode, where the context doesn't own the browser
let page = null;
// The tabs this process opened, and popups they opened. Attached to someone's real Chrome, these
// are the only tabs we may fall back to when ours goes, and the only ones close() may shut.
const own = new WeakSet();
const watched = new WeakSet();
let inflight = 0;
let lastReq = 0;
let reqCount = 0; // monotonic: settle uses it to tell whether the page has fetched for itself yet
// DevTools signals an agent cannot get from the DOM. Bounded, because a chatty page would
// otherwise grow these without limit over a long session, and cleared on navigation so
// "errors on this page" means THIS page rather than everything since the server started.
const LOG_CAP = { console: 200, network: 400 };
// HOW MANY CHILD FRAMES ANY TOOL WILL CONSIDER, and it has to be the same number in every one of
// them or the tools disagree about which frames exist: a ref no snapshot printed cannot be
// resolved, and a locate that searched a 20th frame would spend five queries a frame looking for
// something nothing can name. An ad-heavy page carries dozens; past a handful they are not the page.
const FRAME_CAP = 8;
let consoleLog = [];
let netLog = [];
// Request object -> its log entry, so an outcome can be filled in later. Weak: when Playwright
// drops the Request, the mapping goes with it.
let netIndex = new WeakMap();
// WHAT THE CALLER CANNOT SEE AND HAS TO KNOW: that an attach failed, that this is a throwaway
// signed-out profile, that Firefox is running on a copy of someone's logins. All of it used to go
// to console.error alone -- the MCP server's stderr, which no agent reads -- so a session that was
// signed out looked exactly like one that was not, in every reply, for as long as it lasted.
// Drained into the first reply after a session is built, the same way dialogs are.
let sessionNotes = [];
export const takeSessionNotes = () => sessionNotes.splice(0);
function note(s) {
  const line = `thinbrowser: ${s}`;
  sessionNotes.push(line);
  console.error(line); // still on stderr, for whoever is reading the server's log
}

/**
 * A launch failure that names its own fix.
 *
 * A Firefox that crashes leaves a `lock` symlink pointing at a process id -- inside PLAYWRIGHT'S
 * install directory, not a profile -- and Playwright validates its dependencies by stat-ing every
 * file there, so one dead link fails the launch with a bare ENOENT about a file nobody has heard
 * of. Firefox was unlaunchable on this machine from 2026-10-05 to 2026-12-08 for precisely that,
 * two months during which the engine looked broken and the error named no remedy. One rm fixed it.
 */
function launchHint(e) {
  const msg = String(e?.message ?? e);
  const dead = msg.match(/ENOENT[^']*'([^']*\/lock)'/);
  if (dead) return new Error(`${msg.split("\n")[0]}\nThat is a dead lock symlink left by a browser that crashed, NOT a missing browser. Delete it and this launches again:\n  rm -f ${dead[1]}`);
  if (/Executable doesn't exist/i.test(msg)) return new Error(`${msg.split("\n")[0]}\nRun: npx playwright install ${ENGINE_NAME}`);
  return e;
}

/** A persistent context, so a login made once survives between sessions. Headless unless TB_HEADED=1. */
export async function session({ fresh = false } = {}) {
  if (ctx && !fresh) {
    // AN ATTACHED CONNECTION DIES WHEN THE OWNER RESTARTS CHROME, and that failure does not look
    // like the context death handled below: the transport is gone but `page.isClosed()` still
    // answers false, so the stale handle was reused and the next open() quietly fell through to
    // the tool's OWN signed-out profile. The symptom is a login page on a site the owner is
    // plainly signed into, with nothing in the log to say why - which is exactly what a
    // long-lived MCP server showed for AdMob after a Chrome restart, while a fresh process
    // driving the same browser was signed in. Check the transport before trusting the handles.
    if (attached && browser && !browser.isConnected()) {
      // `own` is left alone: it is a WeakSet, so pages from the dead browser fall out of it on
      // their own and can never match a page from the new connection.
      browser = null; ctx = null; page = null; attached = false;
    }
  }
  if (ctx && !fresh) {
    // A CONTEXT CAN DIE UNDER US and the old code handed the dead handle back regardless, so
    // every later call failed with "Target page, context or browser has been closed" - forever,
    // with no recovery short of restarting the server. It happens for ordinary reasons: the
    // browser crashes, another process takes the persistent profile, or anything calls close().
    // Check the handle is alive, reuse a live tab if there is one, and only rebuild if not.
    try {
      if (page && !page.isClosed()) return page;
      if (attached) page = await ownPage();
      else page = ctx.pages().find((q) => !q.isClosed()) || (await ctx.newPage());
      watch(page);
      return page;
    } catch {
      ctx = null;           // the context itself is gone; fall through and relaunch below
      page = null;
    }
  }
  if (ctx && !attached) await ctx.close().catch(() => {});
  const opts = { headless: process.env.TB_HEADED !== "1", viewport: { width: 1280, height: 900 }, acceptDownloads: true };
  if (CHANNEL && ENGINE_NAME === "chromium") opts.channel = CHANNEL;

  // Attaching is the better default when it is available, so TB_CDP can be left set permanently.
  // That only works if a missing browser degrades instead of throwing: the port is up whenever the
  // owner's Chrome is running and gone when it is not, and a tool that dies on the second case is a
  // tool nobody leaves configured. So a failed attach falls through to this engine's own profile,
  // loudly — silence here would leave a caller thinking it was driving a signed-in session when it
  // was not. TB_CDP_STRICT=1 restores the hard failure for work that is pointless signed out.
  //
  // Attaching is Chromium-only: connectOverCDP speaks the DevTools protocol, and Playwright's
  // Firefox and WebKit builds do not. With TB_BROWSER=firefox and TB_CDP both set, this attached
  // to whatever Chromium answered the port — so a caller who asked for Firefox drove Chrome
  // instead and was never told. Asking for one engine and silently getting another is worse than
  // not attaching at all; it cost an afternoon on 2026-10-22 trying to reach a Firefox extension.
  if (CDP && ENGINE_NAME !== "chromium") {
    note(`TB_CDP cannot attach with TB_BROWSER=${ENGINE_NAME} — attaching speaks the DevTools protocol, which only Chromium does.`);
    note(ENGINE_NAME === "firefox"
      ? `Firefox's route to your logins is TB_FIREFOX_PROFILE, which copies the session out of a real Firefox profile. Without it this is a separate browser, with none of your logins.`
      : `Using ${ENGINE_NAME}'s own profile: a separate browser, with none of your extensions and none of your logins. Unset TB_BROWSER to attach, or unset TB_CDP to silence this.`);
  }
  if (CDP && ENGINE_NAME === "chromium") {
    let endpoint = CDP, found = null;
    if (CDP_AUTO) {
      found = await findCdp();
      endpoint = found?.url ?? null;
      if (!endpoint) note(`TB_CDP=auto found no browser on port ${CDP_PORTS.join(", ")}. Start one with --remote-debugging-port=9222, or anything needing a login will appear logged out.`);
    }
    if (endpoint) try {
      // Its own page, never one of theirs: navigating a tab out from under someone loses whatever
      // they were doing in it.
      browser = await chromium.connectOverCDP(endpoint);
      ctx = browser.contexts()[0];
      if (!ctx) throw new Error(`nothing to attach to at ${endpoint} — is the browser running with --remote-debugging-port?`);
      attached = true;
      if (found) note(`attached to ${found.browser} on ${endpoint}, found by TB_CDP=auto.`);
    } catch (e) {
      if (process.env.TB_CDP_STRICT === "1") throw e;
      note(`could not attach to ${endpoint} (${String(e?.message ?? e).split("\n")[0]}).`);
      note(`falling back to this tool's OWN browser profile — you are NOT on the owner's signed-in session, so anything needing a login will appear logged out. Start Chrome with --remote-debugging-port=${String(endpoint).match(/(\d+)\s*$/)?.[1] ?? "9224"}, or set TB_CDP=auto to find the port instead of naming it, or TB_CDP_STRICT=1 to fail rather than fall back.`);
      browser = null; ctx = null; attached = false;
    }
  }

  if (attached) {
    // ALWAYS A NEW TAB, never a blank one that is already there. Reusing blank tabs kept the
    // owner's Chrome free of the empty tabs that untidy processes leave behind, but every process
    // that opens a tab holds a blank one for a moment before its first goto. On 2026-09-30 an
    // overnight block took the main session's new Gmail tab in that moment, and from then on drove
    // it as its own. A leftover empty tab is a small rudeness; driving someone's live tab is not.
    page = await ownPage();
    watch(page);
    // Follow a tab OUR page opened (a receipt, a checkout) and no other. In a real browser new tabs
    // also come from the person and from every other agent attached to the same Chrome, and adopting
    // one meant the next open() navigated a tab that was not ours and close() shut it. The main
    // session and an overnight block, both attached on 2026-09-29, kept taking each other's tab.
    ctx.on("page", async (q) => {
      // `page` is null after we shut our last tab, and a tab the person opens has no opener either:
      // null === null would adopt it. And `page` can be one of theirs, reached with `tabs to` to
      // read it: a tab THAT opens (a compose window, a sign-in popup) is theirs as well.
      const from = await q.opener().catch(() => null);
      if (!from || from !== page || !own.has(from)) return;
      own.add(q); page = q; watch(q);
    });
    return page;
  }

  if (process.env.TB_EPHEMERAL === "1") {
    browser = await ENGINE.launch({ headless: opts.headless }).catch((e) => { throw launchHint(e); });
    ctx = await browser.newContext({ viewport: opts.viewport });
  } else {
    // Each engine gets its own profile directory: they are not interchangeable on disk, and
    // pointing Firefox at a Chromium profile fails in ways that look like a bug in this tool.
    let dir = ENGINE_NAME === "chromium" ? PROFILE : `${PROFILE}-${ENGINE_NAME}`;
    if (FF_PROFILE && ENGINE_NAME === "firefox") {
      const real = firefoxProfileDir(FF_PROFILE);
      if (!real) {
        note(`TB_FIREFOX_PROFILE=${FF_PROFILE} matches no Firefox profile — looked for that name in ~/.mozilla/firefox/profiles.ini, and for a directory at that path. Running on this tool's own Firefox profile, which has none of your logins.`);
      } else {
        const { dest, copied, reused } = await firefoxProfileCopy(real);
        dir = dest;
        note(reused
          ? `Firefox is on a copy of ${real} taken earlier, so its logins are as of that copy. Signing in again in Firefox refreshes it by itself.`
          : `Firefox is on a copy of ${real} (${copied} session files). Cookies and saved logins come across; a session kept only in localStorage does not, so a site that works that way still looks signed out.`);
      }
    }
    ctx = await ENGINE.launchPersistentContext(dir, opts).catch(async (e) => {
      // FIREFOX REFUSES A PROFILE THAT IS ALREADY OPEN; Chromium tolerates it. Measured both ways
      // 2026-12-08, and it is the whole reason the Firefox suite was flaky where the Chromium one
      // was green: `node --test` runs its files in parallel and they share one profile. The same
      // collision hits real use -- an overnight block beside an interactive session -- and it
      // arrived as "Firefox is already running, but is not responding", a message about a browser
      // the caller never started and cannot go and close.
      //
      // So take a numbered profile of our own instead. Numbered rather than per-pid so the
      // directories are reused instead of accumulating one per run, and said out loud because a
      // separate profile does not have the logins the shared one does -- which is exactly the kind
      // of silent substitution that makes a signed-in session look signed out.
      if (!/already running|has been closed|ProfileInUse|cannot open|in use/i.test(String(e?.message ?? e))) throw launchHint(e);
      for (let i = 2; i <= 9; i++) {
        const alt = `${dir}-${i}`;
        const c = await ENGINE.launchPersistentContext(alt, opts).catch(() => null);
        if (c) {
          note(`${ENGINE_NAME} would not open ${dir}: another process has it open. Using ${alt} for this session — a separate profile, so a login made in the other one is not in this one.`);
          return c;
        }
      }
      throw launchHint(e);
    });
  }
  page = ctx.pages()[0] || (await ctx.newPage());
  watch(page);
  ctx.on("page", (p) => { page = p; watch(p); }); // a link that opens a tab: follow it
  return page;
}

// Dialogs would block the page. Alerts are acknowledged. A confirm is how a page asks "are you
// sure?" before something destructive, so it is DISMISSED unless the click said confirm: true;
// either way the reply says what it asked.
const dialogs = [];
let acceptNextConfirm = false;
export const takeDialogs = () => dialogs.splice(0).map((d) => `a ${d.type} said: "${d.message}" (${d.outcome})`);

/** Append to a bounded log, dropping the oldest. An unbounded one grows for the whole session. */
function push(log, kind, entry) {
  log.push(entry);
  if (log.length > LOG_CAP[kind]) log.splice(0, log.length - LOG_CAP[kind]);
}

/**
 * A tab of ours to drive in someone's real browser: the newest one we still have, else a new one.
 * Never a tab we did not open. The first live tab is theirs (on 2026-09-30 shutting our only tab left
 * the owner's Chrome Web Store tab as the one being driven), and so, possibly, is a blank one: it may
 * be another agent's, opened a moment ago and about to be navigated.
 */
async function ownPage() {
  const all = ctx.pages().filter((q) => !q.isClosed());
  const q = all.filter((x) => own.has(x)).pop() || (await ctx.newPage());
  own.add(q);
  return q;
}

function watch(p) {
  // Once per page: switching back to a tab re-listened, and every dialog was then answered twice.
  if (watched.has(p)) return;
  watched.add(p);
  p.on("download", async (d) => {
    try {
      await mkdir(DOWNLOAD_DIR, { recursive: true });
      const suggested = d.suggestedFilename() || `download-${Date.now()}`;
      // NEVER OVER AN EARLIER FILE. Two exports both called report.csv used to land on one path:
      // the second replaced the first on disk while `downloads` listed both (2026-10-05), and the
      // folder outlives the session, so yesterday's file went the same way. Browsers number the
      // newcomer; so does this. `claimed` covers two downloads finishing at the same moment.
      let to = join(DOWNLOAD_DIR, suggested);
      for (let i = 1; existsSync(to) || claimed.has(to); i++) to = join(DOWNLOAD_DIR, suggested.replace(/(\.[^.]+)?$/, ` (${i})$1`));
      claimed.add(to);
      const name = to.slice(DOWNLOAD_DIR.length + 1);
      await d.saveAs(to);
      const { size } = await import("node:fs").then((fs) => fs.promises.stat(to)).catch(() => ({ size: null }));
      downloaded.push({ name, path: to, bytes: size });
    } catch (e) {
      downloaded.push({ name: "(failed)", path: String(e.message || e).slice(0, 120), bytes: null });
    }
  });
  p.on("dialog", async (d) => {
    const type = d.type();
    const accept = type === "alert" || type === "beforeunload" || (type === "confirm" && acceptNextConfirm);
    if (type === "confirm") acceptNextConfirm = false;
    dialogs.push({ type, message: d.message().slice(0, 200), outcome: accept ? "accepted" : "dismissed; click again with confirm: true to accept it" });
    await (accept ? d.accept() : d.dismiss()).catch(() => {});
  });
  // lastReq, not just the counter: a request cancelled by a navigation fires neither
  // requestfinished nor requestfailed, so `inflight` leaks upward and never returns to 0 -
  // measured, after a settle() keyed on `inflight === 0` hit its cap on every page including
  // example.com. A timestamp cannot leak.
  p.on("request", () => { inflight++; reqCount++; lastReq = Date.now(); });
  const done = () => { inflight = Math.max(0, inflight - 1); };
  p.on("requestfinished", done);
  p.on("requestfailed", done);
  // CONSOLE AND NETWORK, the two things a page will not tell you through the DOM. A tracker that
  // fires, a 500 on an XHR and a thrown error are all invisible to a snapshot: the Apollo pixel on
  // trade-guard.pro was only provable from the network log, because it is injected after hydration
  // and leaves nothing in the served HTML.
  p.on("console", (m) => {
    const type = m.type();
    if (type !== "error" && type !== "warning" && type !== "log") return;
    push(consoleLog, "console", { type, text: m.text().slice(0, 300), at: Date.now() });
  });
  p.on("pageerror", (e) => push(consoleLog, "console", { type: "pageerror", text: String(e.message || e).split("\n")[0].slice(0, 300), at: Date.now() }));
  // Logged when the request is MADE, then updated with its outcome.
  //
  // Recording only on response/requestfailed made a request that had not finished invisible, which
  // hides the two cases you most want to see: a call still hanging, and a tracker whose DNS is
  // slow. It also made the test for third-party requests flaky, because whether the cross-origin
  // fetch had failed yet by the time the page settled was a race.
  p.on("response", (r) => {
    const e = netIndex.get(r.request());
    if (e) e.status = r.status();
  });
  p.on("requestfailed", (r) => {
    const e = netIndex.get(r);
    if (e) { e.status = 0; e.failure = (r.failure()?.errorText || "failed").slice(0, 80); }
  });
  // A new document means a new page's worth of errors; keeping the old ones makes a clean page
  // look broken. Only the main frame counts - an iframe navigating is not a new page.
  //
  // CLEARED WHEN THE NAVIGATION IS REQUESTED, not on framenavigated. framenavigated fires after
  // the new document has committed, which is after its OWN response event, so clearing there
  // deleted the main document's entry - the log read "no requests recorded for this page" on a
  // page that had just served one. Caught by using this on trade-guard.pro while it was 502ing:
  // the 502 itself had vanished from the log.
  p.on("request", (r) => {
    if (r.isNavigationRequest() && r.frame() === p.mainFrame()) { consoleLog = []; netLog = []; }
    const e = { url: r.url().slice(0, 300), method: r.method(), status: null, type: r.resourceType(), at: Date.now() };
    netIndex.set(r, e);
    push(netLog, "network", e);
  });
  // when the DOM last changed, so "still loading" can be told from "not there"
  p.addInitScript(() => {
    window.__abMut = Date.now();
    new MutationObserver(() => { window.__abMut = Date.now(); }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    // Core Web Vitals need an observer running from the start; captured here so metrics() can read
    // them on demand (LCP and CLS are lifecycle measurements, not available after the fact).
    window.__abVitals = { lcp: 0, cls: 0 };
    try {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__abVitals.lcp = Math.round(e.startTime); }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__abVitals.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    } catch (e) { /* older engines: vitals stay 0 */ }
  }).catch(() => {});
}

// A tab's title comes from its renderer, and a renderer can stop answering: in someone's real
// browser Chrome freezes and discards background tabs, and any page can spin. One such tab hung
// the whole listing - a frozen Search Console tab in the owner's Chrome made every `tabs` call sit
// until the 120s ceiling (twice, 2026-09-29) while open() worked fine. So each tab gets a short
// window to answer, null means it did not, and one silent tab no longer holds up the rest.
const TAB_ANSWER_MS = 1500;
function answers(q, ms = TAB_ANSWER_MS) {
  let timer;
  const late = new Promise((r) => { timer = setTimeout(() => r(null), ms); });
  return Promise.race([q.title().catch(() => ""), late]).finally(() => clearTimeout(timer));
}

// The browser process still knows a silent tab's title and address (it keeps them for the tab
// strip), so ask it rather than list a nameless tab. Chromium only; elsewhere this is null.
function fromBrowser(q) {
  let timer;
  const late = new Promise((r) => { timer = setTimeout(() => r(null), TAB_ANSWER_MS * 2); });
  const ask = (async () => {
    const s = await ctx.newCDPSession(q);
    try { return (await s.send("Target.getTargetInfo")).targetInfo; } finally { s.detach().catch(() => {}); }
  })().catch(() => null);
  return Promise.race([ask, late]).finally(() => clearTimeout(timer));
}

/**
 * The open tabs, and switching between them.
 *
 * A link that opens a tab was already followed, but there was no way back and no way to see what
 * else was open — so a flow that opens a receipt in a new tab left the original page unreachable.
 * `to` switches by index or by a substring of the title or URL; `shut` closes one.
 */
export async function tabs({ to, shut } = {}) {
  // Listing must not open a tab: after we shut our last one, attached mode drives nothing until the
  // next call that needs a page.
  if (!(attached && ctx && !page)) await session();
  const all = ctx.pages().filter((q) => !q.isClosed());
  const describe = async (q, i) => {
    const title = await answers(q);
    let name = title || "(untitled)", url = q.url();
    if (title === null) {
      const info = await fromBrowser(q);
      name = `${info?.title || "(untitled)"} [not responding: frozen, discarded or busy]`;
      url = info?.url || url;
    }
    return `${i + 1}${q === page ? " *" : "  "} ${name} — ${url}`;
  };

  const pick = (spec) => {
    if (typeof spec === "number" || /^\d+$/.test(String(spec))) return all[Number(spec) - 1];
    const q = String(spec).toLowerCase();
    return all.find((x) => x.url().toLowerCase().includes(q));
  };

  if (shut !== undefined) {
    const target = pick(shut);
    if (!target) return `no tab matches ${JSON.stringify(shut)}\n` + (await Promise.all(all.map(describe))).join("\n");
    // ATTACHED MEANS BORROWED, here as in close(). Found 2026-10-14: close() spared their tabs, but
    // `shut` closed any tab by number, so one wrong index could take a tab holding an unposted draft.
    if (attached && !own.has(target)) {
      return "that tab is not ours to close: it was open before we attached, or the person opened it. " +
        "Only tabs this session opened can be shut.\n" + (await Promise.all(all.map(describe))).join("\n");
    }
    if (all.length === 1) return "that is the only tab; use close to end the session instead";
    const wasCurrent = target === page;
    await target.close().catch(() => {});
    const left = ctx.pages().filter((q) => !q.isClosed());
    if (wasCurrent) {
      page = attached ? left.filter((q) => own.has(q)).pop() || null : left[left.length - 1];
      if (page) watch(page);
      lastSnap = null;
    }
    return `closed it; ${left.length} tab${left.length === 1 ? "" : "s"} left\n` +
      (await Promise.all(left.map(describe))).join("\n") +
      (page ? "" : "\n(none of these is ours, so none is being driven; the next open() starts a new tab)");
  }

  if (to !== undefined) {
    const target = pick(to);
    if (!target) return `no tab matches ${JSON.stringify(to)}\n` + (await Promise.all(all.map(describe))).join("\n");
    page = target;
    watch(target);
    lastSnap = null; // a different page is a different baseline; the next reply is a full snapshot
    await target.bringToFront().catch(() => {});
    const theirs = attached && !own.has(target)
      ? "this tab is not ours: open() will navigate it, but close() will leave it open, and tabs it opens are not followed.\n" : "";
    // Coming to the front usually wakes a frozen tab. If it still says nothing, a snapshot would
    // only sit until the call ceiling, so say so now. (Not "open a URL here": it may be their tab.)
    const silent = (await answers(target, 5000)) === null;
    // AN EXPLICIT SWITCH WINS over a popup that lands while it is happening. A late tab from an
    // earlier click fires the context's "page" handler, which swings `page` to the popup; on WebKit
    // CI (2026-10-05) "switched to it" then came back describing the popup, not the tab asked for,
    // and every later call would have driven the wrong tab.
    page = target;
    if (silent)
      return theirs + "switched to it, but the tab is not answering (frozen, discarded or busy). Try it again in a moment, or switch to another tab.";
    return theirs + `switched to it\n\n` + (await snapshot());
  }

  // The current tab is marked, because "which one am I driving" is the question this usually answers.
  return (await Promise.all(all.map(describe))).join("\n") + `\n(* is the one being driven)`;
}

/**
 * Files the page downloaded since the session started, saved to disk.
 *
 * A download used to go nowhere: Playwright discards it unless something asks for it, so clicking
 * "Export CSV" appeared to do nothing at all. They now land in a directory and this lists them.
 */
export async function downloads({ waitSeconds = 0 } = {}) {
  await session();
  // A DOWNLOAD LANDS AFTER THE CLICK RETURNS, so asking straight away often finds nothing and the
  // caller has to invent a sleep. My own test had to swallow a bogus `wait` for exactly this.
  // `waitSeconds` waits for the count to grow, and returns the moment it does.
  if (waitSeconds > 0) {
    const had = downloaded.length;
    const until = Date.now() + waitSeconds * 1000;
    while (Date.now() < until && downloaded.length === had) {
      await new Promise((r) => setTimeout(r, 200));
    }
    if (downloaded.length === had) {
      return `nothing downloaded in ${waitSeconds}s.` +
        (downloaded.length ? ` ${downloaded.length} from earlier:\n` +
          downloaded.map((d) => `${d.name} — ${d.path}`).join("\n") : ` (they save to ${DOWNLOAD_DIR})`);
    }
  }
  if (!downloaded.length) return `no downloads yet (they save to ${DOWNLOAD_DIR})`;
  return downloaded.map((d) => `${d.name} — ${d.path}${d.bytes != null ? ` (${d.bytes} bytes)` : ""}`).join("\n");
}

/**
 * Hand a bot wall to the person sitting there, then carry on.
 *
 * This is the honest way past a challenge, and the only one this tool will do. A CAPTCHA exists to
 * ask whether a human is present; if one is, the answer is yes and they can say so themselves. What
 * it refuses to do is *pretend* — spoofing a fingerprint is a race lost on the next update, breaks
 * the terms of most sites worth visiting, and would get the plugin delisted.
 *
 * It works because the profile is persistent: the browser reopens at the same URL with a visible
 * window, the person clears the challenge once, and the cookie that buys stays bought. Later runs
 * go straight through, headless, with no challenge at all.
 *
 * Returns when the wall is gone, or says plainly that it is still there.
 */
export async function solve({ seconds = 180 } = {}) {
  const p = await session();
  const url = p.url();
  if (!url || url === "about:blank") return "no page open to solve";
  if (process.env.TB_EPHEMERAL === "1") {
    return "TB_EPHEMERAL=1 throws the profile away, so solving a challenge here buys nothing that survives. Unset it and try again.";
  }
  if (!process.env.DISPLAY && process.platform === "linux") {
    return "no DISPLAY, so a window cannot be shown. Run this where there is a desktop, or attach to a browser you are already signed into with TB_CDP.";
  }
  if (attached) return "already driving your own browser — clear the challenge in the window you can see, then carry on.";

  // Relaunch visible, on the same engine and persistent profile, at the same page. (TB_CHANNEL
  // still applies if the caller set it.) An earlier version also set TB_CHANNEL=chrome here to get
  // the real Chrome binary, but the channel is read once at load, so that line never took effect:
  // the window was always Playwright's own build, measured 2026-10-05. It is gone rather than wired
  // up, because real Chrome does not get past Cloudflare's strict mode either (see the message at
  // the end), and on a machine without Chrome installed it would have made solve fail outright.
  const wasHeaded = process.env.TB_HEADED;
  process.env.TB_HEADED = "1";
  try {
    await close();
    const q = await session();
    await q.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});
    const deadline = Date.now() + seconds * 1000;
    // Poll the page's own verdict rather than a clock: the challenge is gone when the snapshot
    // stops saying it is there.
    while (Date.now() < deadline) {
      await q.waitForTimeout(1500);
      const state = await q.evaluate(collect, { limit: 5 }).catch(() => null);
      if (state && !state.challenge) {
        await settle(q);
        return `the challenge is cleared, and the profile keeps it — later runs should go straight through.\n\n${await snapshot()}`;
      }
    }
    // STILL CHALLENGED AFTER A PERSON SAT THERE means this is not a CAPTCHA a human can clear here:
    // Cloudflare's strict mode rejects a Playwright-driven browser on sight and loops the challenge
    // forever. Measured on claude.ai 2026-09-25 — 170s of clicking, headed, and again with the real
    // Google Chrome binary. Saying "try again" to that wastes another three minutes, so say the
    // thing that actually works instead.
    return [
      `still challenged after ${seconds}s, which means this site is refusing the automation itself`,
      `rather than asking a question you can answer. Clicking for longer will not change it.`,
      ``,
      `The way in is a browser THIS TOOL DID NOT LAUNCH — one you started yourself, already signed`,
      `in, where the site has already cleared you:`,
      ``,
      `  1. close Chrome, then start it with:  google-chrome --remote-debugging-port=9224`,
      `  2. run this tool with:                TB_CDP=9224`,
      ``,
      `Every tool then drives that session, and close() detaches instead of shutting your browser.`,
    ].join("\n");
  } finally {
    if (wasHeaded === undefined) delete process.env.TB_HEADED; else process.env.TB_HEADED = wasHeaded;
  }
}

/**
 * The page as prose, for when the answer is in the writing rather than the controls.
 *
 * The snapshot describes what you can DO with a page; it deliberately says almost nothing about
 * what the page SAYS, because an outline of a hundred controls plus the full article would be the
 * dump this tool exists to avoid. That left "read the page" going through the `js` escape hatch,
 * which is a gap with a workaround rather than a feature.
 *
 * Takes the main content, drops the furniture (nav, header, footer, script, style, aside), and
 * returns it in slices so a long article can be walked rather than swallowed. `find` jumps to the
 * first slice containing a phrase, which is usually what you actually wanted.
 */
export async function read({ chars = 3000, slice = 1, find = "" } = {}) {
  const p = await session();
  if (showsCreds(p)) return CREDS_REFUSAL;
  // Named, so a child frame can be read with exactly the same rules as the main document. It must
  // stay free of closure: Playwright serialises it to run in the page.
  const extract = () => {
    const root = document.querySelector("main, [role=main], article") || document.body;
    const copy = root.cloneNode(true);
    for (const el of copy.querySelectorAll("nav, header, footer, aside, script, style, noscript, [role=navigation], [role=contentinfo], [role=banner]")) el.remove();
    // A contenteditable field fill_secret typed into holds the secret as page text.
    for (const el of copy.querySelectorAll("[data-ab-secret]")) el.textContent = "(secret)";
    return (copy.innerText || "").replace(/\n{3,}/g, "\n\n").replace(/[ \t]+/g, " ").trim();
  };
  let text = await p.evaluate(extract).catch(() => "");
  // THE MAIN FRAME IS NOT ALWAYS WHERE THE WORDS ARE. An application that lives in an iframe -- an
  // application form, a checkout, an embedded console -- has a main document holding nothing but a
  // wrapper, so this answered "no readable text on this page (it may be an app rather than a
  // document - try snapshot)" about a page covered in text. That is wrong in the most expensive
  // direction: it tells the caller to stop looking. Child frames are consulted only when the main
  // document is thin, so an ordinary page reads exactly as it did before.
  if (text.length < 200) {
    const parts = [];
    const kids = p.frames().filter((f) => f !== p.mainFrame()).slice(0, FRAME_CAP);
    for (let i = 0; i < kids.length && parts.length < 4; i++) {
      const t = await kids[i].evaluate(extract).catch(() => "");
      // ANY text at all, not a minimum length: the frames this exists for are sometimes short (a
      // consent step is three lines), and the frames it should skip -- trackers, pixels -- have no
      // text whatsoever, so emptiness is the honest filter. A length floor picked by eye rejected a
      // real 37-character consent step on the first test written against it.
      if (t.trim()) parts.push(`--- frame f${i + 1}: ${kids[i].url().slice(0, 90)} ---\n${t}`);
    }
    if (parts.length) text = text ? `${text}\n\n${parts.join("\n\n")}` : parts.join("\n\n");
  }
  if (!text) return "no readable text on this page or in its frames (it may be an app rather than a document — try snapshot)";

  const total = Math.max(1, Math.ceil(text.length / chars));

  if (find) {
    const at = text.toLowerCase().indexOf(String(find).toLowerCase());
    if (at < 0) return `"${find}" is not in the ${text.length} characters of this page (${total} slices)`;
    // CENTRED ON THE MATCH, not "whichever slice the match happens to start in". Snapping to a
    // fixed grid cuts the phrase in half whenever it straddles a boundary — which is most of the
    // time with a small window, and is useless exactly when someone is looking for something.
    const from = Math.max(0, at - Math.floor((chars - find.length) / 2));
    const to = Math.min(text.length, from + chars);
    const lead = from > 0 ? "…" : "";
    const tail = to < text.length ? "…" : "";
    return `around "${find}" (character ${at} of ${text.length})\n\n${lead}${text.slice(from, to)}${tail}`;
  }

  const n = Math.min(Math.max(1, slice), total);
  const body = text.slice((n - 1) * chars, n * chars);
  const head = total > 1 ? `slice ${n} of ${total} (${text.length} characters in all)\n\n` : "";
  return head + body;
}

export async function close() {
  // ATTACHED MEANS BORROWED. Closing the context would shut the owner's browser and every tab in
  // it, so only the tabs we opened go, and the connection is dropped. The current tab is not
  // necessarily ours: `tabs to` can switch to one of theirs, and close() used to shut it.
  if (attached) {
    for (const q of ctx?.pages() ?? []) if (own.has(q) && !q.isClosed()) await q.close().catch(() => {});
    if (browser) await browser.close().catch(() => {}); // disconnects; does not kill the browser
    ctx = null; browser = null; page = null; attached = false;
    return;
  }
  if (ctx) await ctx.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
  ctx = null;
  browser = null;
  page = null;
}

/**
 * The page, INCLUDING WHAT IS INSIDE ITS IFRAMES.
 *
 * `collect` runs inside one document, so it could only ever see the main frame — and an iframe is
 * where the interesting controls often live: a payment form, an embedded editor, a consent dialog,
 * a sign-in widget. Those came back as nothing at all, which is the worst kind of failure because
 * the page looked empty rather than looked wrong, and the caller went hunting for a selector that
 * was never going to exist in the document being searched.
 *
 * Each child frame is collected separately and its refs are prefixed — `f2e7` is element 7 in frame
 * 2 — so a ref still addresses exactly one element and `locate` knows which document to look in.
 * Frames that are blank, tiny or cross-origin-unreadable are skipped rather than reported as empty.
 */
async function collectFrames(p, opts) {
  const frames = p.frames().filter((f) => f !== p.mainFrame());
  const out = [];
  let n = 0;
  for (const f of frames) {
    n++;
    if (n > FRAME_CAP) break; // past a handful, frames are ads and trackers rather than the page
    try {
      const url = f.url();
      // A BLANK FRAME USED TO BE DROPPED IN SILENCE, and that silence is what made an iframe modal
      // read as an empty page: the overlay was described, the frame inside it went unmentioned, and
      // nothing said to look again. Name it -- "wait and ask again" is a different instruction from
      // "there is nothing here", and only one of them is true.
      if (!url || url === "about:blank") {
        out.push("", `frame f${n}: still blank -- it has not finished loading. Snapshot again in a moment.`);
        continue;
      }
      const got = await f.evaluate(collect, { ...opts, limit: Math.min(opts.limit ?? 60, 25) });
      if (!got.lines.length) continue;
      const label = `frame f${n}: ${got.title || new URL(url).host}`;
      // Prefix the refs so they stay unique across documents.
      const body = render(got, { ...opts, withText: false })
        .split("\n").slice(2)
        .map((l) => l.replace(/\[e(\d+)\]/g, `[f${n}e$1]`))
        .filter(Boolean);
      if (body.length) out.push("", label, ...body.map((l) => "  " + l));
    } catch {
      // A cross-origin frame we cannot read is named, not silently dropped: knowing it is there and
      // unreadable is what tells a caller to look for another way in.
      out.push("", `frame f${n}: (a different origin; its contents cannot be read from here)`);
    }
  }
  return out;
}

export async function snapshot(opts = {}) {
  const p = await session();
  if (showsCreds(p)) return CREDS_REFUSAL;
  const main = render(await p.evaluate(collect, opts), opts);
  const frames = await collectFrames(p, opts);
  const out = frames.length ? main + "\n" + frames.join("\n") : main;
  // Asking for the page in full resets what "changed" is measured against, so an explicit
  // snapshot always tells the whole truth and the next diff is honest about the same baseline.
  if (!opts.find && !opts.scope) lastSnap = out;
  // The notes go in front of the page, never into lastSnap: the diff baseline has to stay the page
  // itself, or the next action would report a warning as a change to the document.
  const notes = takeSessionNotes();
  return notes.length ? notes.join("\n") + "\n\n" + out : out;
}

/**
 * Wait until the page is usable, which is NOT the same as networkidle.
 *
 * networkidle needs 500ms with no requests at all, so a page that polls, beacons analytics or
 * holds a socket open never reaches it and burns the whole timeout every single navigation.
 * Measured 2026-09-24: the boss dashboard finishes domcontentloaded in 116ms and then waits the
 * full 4000ms for a silence that never arrives - a 34x tax - and docs.stripe.com does the same.
 * Two of four real pages timed out; the two that did not still paid 500-1500ms, because 500ms of
 * enforced silence is networkidle's floor by definition.
 *
 * So ask the two questions that actually decide whether a page can be driven: has the DOM
 * stopped changing, and is anything still in flight. Both signals already exist (__abMut is set
 * by a MutationObserver in the init script, inflight by the request hooks above). Returns as soon
 * as they agree, rather than waiting out a clock.
 */
async function settle(p, ms = 2000) {
  await p.waitForLoadState("domcontentloaded", { timeout: ms }).catch(() => {});
  const start = Date.now(), end = start + ms;
  // A GATE BEFORE THE EARLY EXIT CAN FIRE. Straight after first paint there is a window where the
  // DOM is quiet and nothing has been requested yet, because the page's own script has not run its
  // fetches. Exiting there returns a shell: the boss dashboard came back reading "Scanning ~ ..."
  // with every data card still empty.
  //
  // This used to be a flat 400ms wait, and that turned out to be the binding constraint on most
  // pages rather than the page itself: measured 2026-09-25, settle exited at 426-430ms on three of
  // four real pages — the floor plus one poll tick — while the page had been ready earlier.
  //
  // So the gate now opens on the SIGNAL rather than the clock: once the page has issued a request
  // of its own since navigation, its script is demonstrably running and the quiet checks below can
  // be trusted. The 150ms is only a backstop for a page that never fetches anything at all.
  //
  // Verified to change the waiting and not the answer: identical snapshots on five live pages, and
  // on the boss dashboard — the page this floor was written for — it is both faster (2370ms ->
  // 1400ms) and MORE consistent, returning the same 2605 characters on every run where the old
  // floor returned 2578/2603/2605 and so was sometimes catching the page mid-render.
  const FLOOR = 150;
  const reqAtStart = reqCount;
  while (Date.now() < end) {
    const elapsed = Date.now() - start;
    if (elapsed < FLOOR && reqCount === reqAtStart) { await p.waitForTimeout(40); continue; }
    const quiet = await p.evaluate(() => Date.now() - (window.__abMut || 0)).catch(() => 9999);
    // 250ms since the last DOM change AND since the last request STARTED. Both are timestamps,
    // so neither can get stuck the way a counter does; a page with a heartbeat settles between
    // beats instead of never settling at all.
    if (quiet >= 200 && Date.now() - lastReq >= 200) return await framesSettle(p);
    await p.waitForTimeout(40);
  }
  await framesSettle(p);
}

/**
 * Wait for a child frame that is still ARRIVING.
 *
 * settle() watches the main frame alone, because __abMut and the request hooks belong to the main
 * document. A modal that lives in a cross-origin iframe therefore settles instantly and wrongly:
 * the main frame IS quiet, since all it did was add an overlay div. Measured 2026-12-08 on a
 * Jobvite application form -- click("Apply Now") answered with a snapshot whose entire content was
 * `overlay: "" covers 99% of the screen`, while the five-step form inside the iframe took another
 * nine seconds to arrive. The honest reading of that reply is "I am blind", and an afternoon went
 * into working around a capability that had been there all along.
 *
 * A blank-or-loading child frame is a POSITIVE signal that something is coming, unlike
 * networkidle's wait for silence, so this returns the moment the frames are done and costs a page
 * with no pending frames nothing at all.
 */
async function framesSettle(p, ms = 6000) {
  const pending = async () => {
    const out = [];
    for (const f of p.frames().slice(0, FRAME_CAP + 1)) {
      if (f === p.mainFrame() || f.isDetached()) continue;
      // THE SRC IS THE QUESTION, NOT THE URL. A frame with no src is either one a script writes
      // into or a srcdoc: the first NEVER reports itself complete, because document.write leaves
      // the document open, and the second is complete the moment it exists. Neither is ever worth
      // waiting for. Gating on the url instead looked correct on Chromium, which reports a
      // script-written frame as about:blank -- and cost 6.3 SECONDS PER ACTION on Firefox, which
      // reports that same frame as the PARENT's url, so the readyState branch ran, found "loading"
      // and waited out the whole budget on a frame that would never finish. Measured on both
      // engines over real HTTP, 2026-12-08; an earlier probe using setContent could not see the
      // difference, because there the page's own url is about:blank too.
      const src = await f.frameElement().then((h) => h.getAttribute("src")).catch(() => null);
      if (!src || !src.trim() || /^about:/i.test(src.trim())) continue;
      const url = f.url();
      if (!url || url === "about:blank") { out.push(f); continue; } // somewhere to go, not there yet
      // Navigated: ask it. A cross-origin frame cannot answer, and a real url is as much as can be
      // asked of it; collectFrames then says plainly that its contents are unreadable.
      const ready = await f.evaluate(() => document.readyState !== "loading").catch(() => true);
      if (!ready) out.push(f);
    }
    return out;
  };
  if (!(await pending()).length) return;
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await p.waitForTimeout(100);
    if (!(await pending()).length) return;
  }
}

// Two URLs pointing at the same page, hash aside. Used after a failed navigation to tell "the
// browser is still on the page it was already on" from "it actually moved".
function sameLocation(a, b) {
  try {
    const x = new URL(a), y = new URL(b);
    return x.origin === y.origin && x.pathname === y.pathname && x.search === y.search;
  } catch {
    return a === b;
  }
}

export async function open(url) {
  if (/^file:/i.test(String(url))) {
    let f = null;
    try { f = fileURLToPath(url); } catch { /* not a usable file URL; goto will say so */ }
    if (f && isCredsFile(f))
      return `refused: ${url} is the credentials file fill_secret reads. Opening it would put every value in it into this conversation; use fill_secret with a key name instead.`;
  }
  const p = await session();
  const res = await p.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 }).catch((e) => ({ error: e.message }));
  await settle(p);
  // Describe the tab we actually navigated. open() is an explicit navigation, so if a popup opens
  // while the page loads (or a stray one from an earlier action arrives late), its "page" event
  // must not swing the current tab out from under us and make snapshot() report the popup instead.
  // That is the WebKit-CI flake of 2026-09-25: a receipt tab opened by the previous test landed
  // mid-open and open() snapshotted it rather than the page it had just loaded. Switching to a
  // popup is the tabs tool's job, never a silent side effect of open().
  page = p;
  // A goto that THREW never arrived. A download aborts the navigation and leaves the old page in
  // place; an invalid or dead URL is rejected before anything moves. Either way the browser is still
  // on whatever it showed before, so snapshotting now would describe that PREVIOUS page -- its refs,
  // its login flag, its form -- under the URL the caller just asked for, and an agent would go on to
  // fill a "login form" that belongs to a page it never left. Report the failure and where the
  // browser really is instead of dressing up the last page as this one. (An HTTP 403/404 does NOT
  // throw -- it resolves with a response -- so a served error or block page still comes through the
  // branch below, which is exactly where that content belongs.)
  if (res?.error) {
    const msg = res.error.split("\n")[0];
    const at = p.url();
    const stale = at && !/^(about:|chrome-error:)/.test(at) && !sameLocation(at, url);
    return `could not load ${url}: ${msg}`
      + (/download is starting/i.test(msg) ? "\nThat URL is a file download, not a page — fetch it directly rather than opening it." : "")
      + (stale ? `\nThe browser did not move; it is still on ${at}, so a snapshot now would describe that page, not this URL.` : "");
  }
  // res IS NULLABLE. Playwright returns null from goto() when the navigation produced no response
  // of its own — a same-document jump, and on Firefox a file:// load. An earlier version of this
  // line had a `res &&` guard, a rewrite dropped it, and the result was a null dereference that
  // Chromium never hit and Firefox hit on every single test: 25 of 44 red, from one missing guard.
  const status = res && res.status() >= 400 ? `HTTP ${res.status()}\n` : "";
  return status + (await snapshot());
}

/** A snapshot ref or a short description, as a Playwright locator for one visible element. */
export async function locate(target) {
  const p = await session();
  const t = String(target).trim();
  if (/^e\d+$/.test(t)) return p.locator(`[data-ab="${t}"]`).first();
  // A prefixed ref (f2e7) addresses an element inside the nth child frame.
  const inFrame = t.match(/^f(\d+)e(\d+)$/);
  if (inFrame) {
    const frames = p.frames().filter((f) => f !== p.mainFrame());
    const f = frames[Number(inFrame[1]) - 1];
    if (!f) return null;
    return f.locator(`[data-ab="e${inFrame[2]}"]`).first();
  }
  const m = t.match(/^(button|link|textbox|checkbox|radio|tab|menuitem|combobox|heading|option)\s+["“]?(.+?)["”]?$/i);
  // Exact name first, then a substring. Both used to be substring matches (Playwright's default), so
  // the exact pass never happened: 'button "Save"' pressed an earlier "Save draft" (2026-10-05).
  const candidatesIn = (root) => m
    ? [root.getByRole(m[1].toLowerCase(), { name: m[2], exact: true }), root.getByRole(m[1].toLowerCase(), { name: m[2], exact: false })]
    : [root.getByRole("button", { name: t }), root.getByRole("link", { name: t }), root.getByLabel(t), root.getByPlaceholder(t), root.getByText(t, { exact: false })];
  // THE MAIN FRAME FIRST, THEN THE CHILD FRAMES, because a page-level getByRole does not reach
  // into an iframe. So a description could only ever find main-frame elements, and anything inside
  // a modal, a payment form or an embedded application was addressable only by a ref dug out of a
  // snapshot by hand -- which is what every step of a Jobvite application cost on 2026-12-08, with
  // the tool looking incapable of something it could already do. Main-frame precedence is kept
  // exactly as it was: a frame is consulted only when nothing in the page itself matched, so no
  // target that used to resolve resolves differently now.
  // Capped for that reason and for cost: each root is up to five queries, and locateOrExplain
  // retries this every 250ms for four seconds whenever the target is not there yet.
  const roots = [p, ...p.frames().filter((f) => f !== p.mainFrame()).slice(0, FRAME_CAP)];
  for (let ri = 0; ri < roots.length; ri++) {
    for (const c of candidatesIn(roots[ri])) {
      const n = await c.count().catch(() => 0);
      const visible = [];
      for (let i = 0; i < Math.min(n, 8); i++) if (await c.nth(i).isVisible().catch(() => false)) visible.push(c.nth(i));
      if (!visible.length) continue;
      // FIRST-MATCH-WINS WAS SILENTLY WRONG. On Google Groups "Create group" is both the sidebar
      // button and the wizard's submit; taking the first one reopened the sidebar instead of
      // creating the group, and nothing in the reply said a choice had been made. Still act on the
      // first (usually right, and stopping would be worse), but record it so the reply can say so.
      if (visible.length > 1) {
        const where = await Promise.all(visible.slice(0, 4).map(async (v) => {
          const d = await describe(v).catch(() => "element");
          const box = await v.boundingBox().catch(() => null);
          return box ? `${d} at ${Math.round(box.x)},${Math.round(box.y)}` : d;
        }));
        lastAmbiguity = `${visible.length} visible elements match ${JSON.stringify(t)} - used the first. Others: ${where.slice(1).join("; ")}. Pass a snapshot ref (e12) to be exact.`;
      }
      // Which frame it came from is not a detail: the refs in that frame are spelled f2e7, and a
      // caller who does not know it matched in a frame cannot address its siblings at all.
      if (ri > 0) lastFrameHit = `matched inside frame f${ri}, not the page itself - elements there are addressed as f${ri}eN, and a ref is exact where a description is a guess.`;
      return visible[0];
    }
  }
  return null;
}

/**
 * How much of a page is actually THERE right now: visible interactive controls, and how much text.
 * Cheap enough to call on a miss, and it is what separates "no such button" from "nothing has
 * rendered yet", which read identically to a caller and are opposite instructions.
 */
async function pageSubstance(p) {
  return p.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0";
    };
    const controls = [...document.querySelectorAll(
      'a,button,input,select,textarea,[role="button"],[role="link"],[role="textbox"],[contenteditable="true"]')]
      .filter(vis).length;
    const text = (document.body?.innerText || "").trim().length;
    // The usual "still working" tells, so a spinner is not mistaken for a finished empty page.
    const busy = Boolean(
      document.querySelector('[aria-busy="true"],[role="progressbar"],.loading,.spinner,.skeleton')
      || /\bloading\b|\bplease wait\b/i.test((document.body?.innerText || "").slice(0, 400)));
    return { controls, text, busy };
  }).catch(() => ({ controls: 0, text: 0, busy: false }));
}

/** A page with almost nothing on it has not finished, whatever the load event said. */
const looksUnrendered = (s) => s.busy || (s.controls <= 2 && s.text < 120);

/**
 * locate(), but a miss is investigated rather than reported flat.
 *
 * WHY. A miss has two causes that look identical and mean opposite things: the element is not on
 * this page, or the page has not drawn it yet. Single-page apps produce the second constantly --
 * the content arrives after navigation has long since settled. Treating that as "not there" is the
 * expensive direction: it cost a real duplicate-send scare on 2026-09-28, where a Gmail Sent
 * search rendered zero rows and the honest answer "I cannot tell" was reported as "it did not
 * send".
 *
 * So: on a miss, if the page looks unrendered, wait for it and try again; and either way record
 * WHICH of the two it was, so the reply can say "not on this page" or "the page had not rendered".
 */
export async function locateOrExplain(target, { waitMs = 4000 } = {}) {
  let loc = await locate(target).catch(() => null);
  if (loc) return loc;
  const p = await session();
  let sub = await pageSubstance(p);
  if (looksUnrendered(sub)) {
    const end = Date.now() + waitMs;
    while (Date.now() < end) {
      await p.waitForTimeout(250);
      loc = await locate(target).catch(() => null);
      if (loc) { lastMiss = null; return loc; }
      sub = await pageSubstance(p);
      if (!looksUnrendered(sub)) break;        // it filled in, and the target still is not there
    }
    loc = await locate(target).catch(() => null);
    if (loc) { lastMiss = null; return loc; }
  }
  lastMiss = looksUnrendered(sub)
    ? `the page still looks unrendered after waiting (${sub.controls} visible controls, `
      + `${sub.text} chars of text${sub.busy ? ", and it reports itself busy" : ""}), so this is `
      + `"cannot tell yet", NOT "not present" -- do not conclude the thing is absent`
    : `the page is populated (${sub.controls} visible controls, ${sub.text} chars) and still has `
      + `no match, so it is genuinely not on this page`;
  return null;
}

// Set by locate() when a target was ambiguous; drained by whatever acted, so the reply can admit
// that it picked one of several rather than leaving the caller to find out from the result.
let lastAmbiguity = null;
export const takeAmbiguity = () => { const a = lastAmbiguity; lastAmbiguity = null; return a; };

// Set by locate() when the match came from inside a child frame rather than the page.
let lastFrameHit = null;
export const takeFrameHit = () => { const f = lastFrameHit; lastFrameHit = null; return f ? [f] : []; };

// Set by locateOrExplain() when nothing matched, saying WHICH kind of miss it was.
let lastMiss = null;
export const takeMiss = () => { const m = lastMiss; lastMiss = null; return m; };

/** Formats the miss reason for a reply, or nothing when there is none to add. */
function missNote() {
  const m = takeMiss();
  return m ? `\n  (${m})` : "";
}

/**
 * How an element is named in replies: its label, never a field's value. (A value can be a secret
 * just typed by fill_secret; the first version of this read it back into the transcript.)
 */
const describe = async (loc) => loc.evaluate((el) => {
  const tag = el.tagName.toLowerCase();
  const isButton = tag === "input" && ["submit", "button", "reset"].includes(el.type);
  const lab = () => {
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) return l.innerText; }
    const w = el.closest("label");
    if (!w) return "";
    const c = w.cloneNode(true);
    c.querySelectorAll("select, textarea, input, button").forEach((x) => x.remove());
    return c.textContent;
  };
  const field = ["input", "textarea", "select"].includes(tag) && !isButton;
  // In a contenteditable editor the text IS the value, so naming it by its text read a fill_secret
  // value straight back - in fill_secret's own reply, "filled div "<the key>"" (2026-10-05).
  const secret = !field && el.dataset?.abSecret;
  const txt = el.getAttribute("aria-label") || (secret ? el.getAttribute("title") || el.getAttribute("placeholder") || "(secret)"
    : field ? lab() || el.getAttribute("placeholder") || el.getAttribute("name") : isButton ? el.value : el.innerText) || "";
  return `${field ? "field" : tag} "${txt.replace(/\s+/g, " ").trim().slice(0, 60)}"`;
}).catch(() => "element");

/**
 * Make sure a click lands on the target: scroll it into view, and if something else sits on top
 * (a cookie bar, a chat bubble, a sticky footer), press its dismiss button or hide it. Returns a
 * note for each thing moved out of the way.
 */
async function clearPath(p, loc) {
  const notes = [];
  for (let round = 0; round < 3; round++) {
    await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
    const box = await loc.boundingBox().catch(() => null);
    if (!box) return notes;
    // THE POINT IS MEASURED IN THE TARGET'S OWN DOCUMENT. boundingBox() is relative to the main
    // page, but elementFromPoint() runs in the target's frame, so for anything inside an iframe the
    // two disagreed by the frame's offset: clicking a button in a card form hit a DIFFERENT control
    // in that frame, took it for an overlay and hid it (seen 2026-10-05, "hid an overlay covering
    // the target: Bravo" on a frame with no overlay at all).
    const note = await loc.evaluate((target) => {
      const r = target.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      // NEITHER elementFromPoint NOR contains() CROSSES A SHADOW BOUNDARY, and the two together
      // hid the very component this was trying to click. For a point over shadow content
      // elementFromPoint returns the shadow HOST, and host.contains(itsOwnShadowChild) is false,
      // so a button inside a web component looked like a foreign element sitting on the target:
      // the host was taken for an overlay and given visibility:hidden — which hid the button too.
      // The click then "succeeded" through the DOM-click fallback and said so, while everything
      // afterwards saw an invisible component, so the damage surfaced one call later as a field
      // that could not be filled. Every control on a component-framework page (YouTube, Salesforce
      // Lightning, anything built on Lit, Polymer or Stencil) went that way.
      //
      // So descend through open shadow roots to the element actually under the point, and compare
      // ancestry through HOSTS as well as parents. `climb` is that composed walk, and the
      // fixed/sticky search needs it too: a component-based cookie bar keeps its position on the
      // host, which parentElement alone can never reach from inside the shadow tree.
      const climb = (el) => { const out = []; for (let n = el; n; n = n.parentNode || n.host || null) out.push(n); return out; };
      let hit = document.elementFromPoint(x, y);
      while (hit && hit.shadowRoot) {
        const inner = hit.shadowRoot.elementFromPoint(x, y);
        if (!inner || inner === hit) break;
        hit = inner;
      }
      if (!hit || target === hit || target.contains(hit) || climb(target).includes(hit)) return null;
      let layer = hit;
      for (const n of climb(hit)) {
        if (n === document.body) break;
        if (n.nodeType !== 1) continue; // a ShadowRoot on the way out has no style of its own
        const pos = getComputedStyle(n).position;
        if (pos === "fixed" || pos === "sticky") { layer = n; break; }
      }
      const say = (el) => `"${(el.innerText || el.getAttribute("aria-label") || el.tagName).replace(/\s+/g, " ").trim().slice(0, 60)}"`;
      // A CONSENT BAR THAT IS ITSELF A WEB COMPONENT kept its Accept button inside the host's own
      // shadow root, where querySelectorAll cannot see it. So the polite path — press the button
      // the site put there — was skipped and the bar was merely hidden instead. Nothing LOOKED
      // broken, because hiding does clear the path; but the consent was never given, so the site
      // is free to serve the bar again on the next navigation and the run fights it on every
      // single page, hiding a new copy each time. Same descent as the snapshot's walker, scoped
      // to this layer, and descendants-only as querySelectorAll was: the layer is never its own
      // dismiss button.
      const clickable = [];
      const reach = (el) => {
        if (el.matches('button, a, [role="button"]')) clickable.push(el);
        if (el.shadowRoot) for (const c of el.shadowRoot.children) reach(c);
        for (const c of el.children) reach(c);
      };
      if (layer.shadowRoot) for (const c of layer.shadowRoot.children) reach(c);
      for (const c of layer.children) reach(c);
      const dismiss = clickable.find((b) =>
        /^(accept( all)?( cookies)?|agree|i agree|got it|ok(ay)?|close|dismiss|no,? thanks|reject( all)?|decline|continue without accepting|×|✕|x)$/i.test((b.innerText || b.getAttribute("aria-label") || "").trim()));
      if (dismiss) { dismiss.click(); return `pressed ${say(dismiss)} on an overlay ${say(layer)}`; }
      const what = say(layer); // before hiding: a hidden element has no innerText
      layer.style.setProperty("visibility", "hidden", "important");
      layer.dataset.abHidden = "1";
      return `hid an overlay covering the target: ${what}`;
    });
    if (!note) return notes;
    notes.push(note);
    await p.waitForTimeout(300);
  }
  return notes;
}

// The last snapshot we handed back, so the next one can say what CHANGED instead of repeating it.
// Reset on navigation, where "changed" stops being meaningful.
let lastSnap = null;
let diffsOn = true;
/** Turn diff replies off (the benchmark measures both routes; callers who want every reply in full). */
export function setDiffs(on) { diffsOn = !!on; lastSnap = null; }

/**
 * What an action returns: what happened, then the page.
 *
 * THE PAGE IS SENT AS A DIFF WHERE THAT IS HONEST, and this is the single biggest saving in real
 * use. A page costs ~3,000 characters; a ten-step task used to cost ten of those, even though
 * steps two through ten mostly re-sent what step one already said. Clicking "Next" in a wizard
 * changes a handful of lines and repeats sixty.
 *
 * So after an action on the SAME page, only the added, removed and changed lines go back, with a
 * count of what held still. The full snapshot is still sent when it is the honest answer: on a new
 * URL, when there is nothing to compare against, or when more than half the page moved — past that
 * point a diff is both longer and harder to read than simply saying what is there now.
 *
 * Refs survive a re-render (they live on the element), which is what makes the comparison mean
 * something: a line that is "unchanged" really is the same element, not a coincidence of text.
 */
function diffSnap(prev, next) {
  if (!prev) return { text: next, full: true };
  const line = (l) => l.trim();
  const prevLines = prev.split("\n").map(line);
  const nextLines = next.split("\n").map(line);
  const prevSet = new Set(prevLines);
  const nextSet = new Set(nextLines);
  const added = nextLines.filter((l) => l && !prevSet.has(l));
  const gone = prevLines.filter((l) => l && !nextSet.has(l));
  const held = nextLines.filter((l) => l && nextSet.has(l) && prevSet.has(l)).length;
  if (!added.length && !gone.length) return { text: `the page is unchanged (${held} elements)`, full: false };
  // More than half the page moved: a diff stops being the shorter or clearer answer.
  if (added.length + gone.length > held) return { text: next, full: true };
  const body = [
    `changed: +${added.length} -${gone.length}, ${held} unchanged`,
    ...added.slice(0, 30).map((l) => `+ ${l}`),
    ...gone.slice(0, 10).map((l) => `- ${l}`),
  ];
  if (added.length > 30) body.push(`… ${added.length - 30} more added (ask for a snapshot to see all)`);
  return { text: body.join("\n"), full: false };
}

async function after(p, before, notes, { snap = true } = {}) {
  await settle(p, 3000);
  const out = [...notes, ...takeDialogs(), ...takeSessionNotes(), ...takeFrameHit()];
  const moved = p.url() !== before;
  if (moved) out.push(`now at ${p.url()}`);
  if (snap) {
    // THE BASELINE IS TAKEN BEFORE THE FRESH SNAPSHOT, because snapshot() updates lastSnap itself.
    // Reading it afterwards compared the page against a copy of itself and answered "the page is
    // unchanged" to every action, however much had moved -- a wrong answer that was also short,
    // so it looked like a saving in the benchmark right up until a test asked what it actually said.
    const baseline = lastSnap;
    const fresh = await snapshot({ limit: 40 });
    // A new document is a new page; there is nothing meaningful to diff against.
    const d = moved || !diffsOn ? { text: fresh, full: true } : diffSnap(baseline, fresh);
    lastSnap = fresh;
    out.push("", d.text);
  }
  return out.join("\n");
}

export async function click(target, opts = {}) {
  const p = await session();
  // confirm: true is permission for a confirm THIS click raises, so it ends with the click. It used
  // to stay armed whenever the click raised none (or missed its target), and the next confirm
  // anything raised was accepted: measured 2026-10-05, click(Save, confirm) then Enter on a Delete
  // button answered "Delete everything?" with yes.
  acceptNextConfirm = !!opts.confirm;
  try {
    const loc = await locateOrExplain(target);
    if (!loc) return `no visible element matches ${JSON.stringify(target)}${missNote()}\n\n${await snapshot({ find: /^e\d+$/.test(target) ? "" : String(target).split(/\s+/).pop(), limit: 20 })}`;
    const what = await describe(loc);
    const ambiguous = takeAmbiguity();
    if (await loc.isDisabled().catch(() => false)) return `${what} is disabled`;
    const notes = await clearPath(p, loc);
    if (ambiguous) notes.push(ambiguous);
    const before = p.url();
    try {
      await loc.click({ timeout: 5000 });
    } catch (e) {
      // last resort: the DOM click, which no overlay can intercept
      await loc.evaluate((el) => el.click()).catch(() => {});
      notes.push(`regular click failed (${e.message.split("\n")[0].slice(0, 80)}); used a DOM click`);
    }
    return await after(p, before, [`clicked ${what}`, ...notes], opts);
  } finally {
    acceptNextConfirm = false;
  }
}

/**
 * Type into one field, or into many in a single call.
 *
 * `fields` is the reason this exists. A six-field form used to cost six MCP round-trips, and the
 * round-trip - model turn, transport, tool dispatch - dwarfs the typing. Filling them in one call
 * turns a sign-up form from six exchanges into one. Each field is still located and cleared
 * individually, so a batch behaves exactly like the single calls it replaces; the only thing
 * removed is the waiting in between.
 *
 * A field that cannot be found does not abort the rest: the reply names which ones missed, so a
 * partly-filled form can be finished rather than started over.
 */
export async function fill(target, value, { submit = false, fields = null } = {}) {
  const p = await session();

  if (Array.isArray(fields) && fields.length) {
    // THREE OUTCOMES, AND THE REPLY KEEPS THEM APART. A field that took the text, one that was not
    // there, and one that was there but would not take it (read-only, disabled, not a text field).
    // The third used to be listed as filled AND as missing, after Playwright's 30s default wait for
    // it to become editable, so one read-only field cost half a minute and four of them ran the
    // whole call into its ceiling. It gets 5s, the same allowance as a click.
    const done = [], missed = [], refused = [];
    let lastFilled = null;
    for (const f of fields) {
      const loc = await locate(f.target).catch(() => null);
      if (!loc) { missed.push(f.target); continue; }
      await clearPath(p, loc);
      const took = await loc.fill(String(f.value ?? ""), { timeout: 5000 }).then(() => true, () => false);
      if (took) { done.push(await describe(loc)); lastFilled = loc; } else refused.push(await describe(loc));
    }
    const lines = [];
    if (done.length) lines.push(`filled ${done.length}: ${done.join(", ")}`);
    if (missed.length) lines.push(`no visible field matched: ${missed.map((m) => JSON.stringify(m)).join(", ")}`);
    if (refused.length) lines.push(`found but would not take text (read-only, disabled or not a text field): ${refused.join(", ")}`);
    if (!submit) return lines.join("\n") || "nothing to fill";
    // Enter goes into the last field that actually took text, and the reply says "pressed Enter"
    // only when it was: it used to claim it even when the last field was missing and nothing went.
    if (!lastFilled) return [...lines, "nothing was filled, so Enter was not pressed"].join("\n");
    const before = p.url();
    await lastFilled.press("Enter");
    return after(p, before, [...lines, "pressed Enter"]);
  }

  // A missing value used to be typed as the word "undefined" and reported as a success.
  if (target == null || target === "") return "fill needs a target and a value, or a fields array";
  if (value == null) return `fill needs a value; nothing was typed into ${JSON.stringify(target)}`;
  const loc = await locateOrExplain(target);
  if (!loc) return `no visible field matches ${JSON.stringify(target)}${missNote()}`;
  await clearPath(p, loc);
  await loc.fill(String(value));
  const what = await describe(loc);
  if (!submit) return `filled ${what}`;
  const before = p.url();
  await loc.press("Enter");
  return after(p, before, [`filled ${what} and pressed Enter`]);
}

/**
 * Type with REAL per-key keystrokes, for the fields `fill` cannot satisfy. `fill` sets the value
 * and fires one input event, which is right for almost everything and far faster; but a masked
 * input, a search box that reacts only to keypresses, or a submit button that stays disabled until
 * it has seen genuine keydown/keyup events needs the keys pressed one at a time. Clears the field
 * first (unless clear:false) so the keystrokes replace rather than append, and presses Enter after
 * when submit is set.
 */
export async function type(target, text, { submit = false, clear = true, delay = 25 } = {}) {
  if (target == null || target === "") return "type needs a target and text";
  if (text == null) return `type needs text; nothing was typed into ${JSON.stringify(target)}`;
  const p = await session();
  const loc = await locateOrExplain(target);
  if (!loc) return `no visible field matches ${JSON.stringify(target)}${missNote()}`;
  await clearPath(p, loc);
  await loc.click({ timeout: 5000 }).catch(() => {});
  if (clear) await loc.fill("").catch(() => {});
  await loc.pressSequentially(String(text), { delay });
  const what = await describe(loc);
  if (!submit) return `typed into ${what}`;
  const before = p.url();
  await loc.press("Enter");
  return after(p, before, [`typed into ${what} and pressed Enter`]);
}

/** Read one key from the creds store. The value goes to the page and nowhere else. */
function secretValue(key) {
  const raw = readFileSync(CREDS, "utf8");
  const line = raw.split("\n").find((l) => l.replace(/^export\s+/, "").startsWith(`${key}=`));
  if (!line) return null;
  return line.replace(/^export\s+/, "").slice(key.length + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
}

export async function fillSecret(target, key) {
  if (!/^[A-Z0-9_]+$/.test(key)) return "key must be an env-style name like STRIPE_SECRET_KEY";
  const value = secretValue(key);
  if (value == null) return `no ${key} in the creds store`;
  const p = await session();
  const loc = await locateOrExplain(target);
  if (!loc) return `no visible field matches ${JSON.stringify(target)}${missNote()}`;
  await clearPath(p, loc);
  await loc.evaluate((el) => { el.dataset.abSecret = "1"; });
  await loc.fill(value);
  return `filled ${await describe(loc)} from ${key} (value not shown; snapshots show it as (secret))`;
}

export async function select(target, option) {
  const p = await session();
  const loc = await locateOrExplain(target);
  if (!loc) return `no visible dropdown matches ${JSON.stringify(target)}${missNote()}`;
  const native = await loc.evaluate((el) => el.tagName === "SELECT").catch(() => false);
  if (native) {
    // LOOK BEFORE ASKING PLAYWRIGHT. selectOption waits its full 30s default for an option that is
    // not there, and the label-then-value fallback made that twice: a misspelt option cost a whole
    // minute (60.4s, measured 2026-10-05) before saying so. Read the options instead, allowing a few
    // seconds for a list that fills in after a fetch, and name what IS offered when there is no match.
    const want = String(option);
    const find = (opts) => opts.find((o) => o.label === want) || opts.find((o) => o.value === want)
      || opts.find((o) => o.label.trim().toLowerCase() === want.trim().toLowerCase());
    const options = () => loc.evaluate((el) => [...el.options].map((o) => ({ label: o.label || o.text, value: o.value }))).catch(() => []);
    let opts = await options(), hit = find(opts);
    for (const end = Date.now() + 3000; !hit && Date.now() < end; hit = find(opts)) {
      await p.waitForTimeout(250);
      opts = await options();
    }
    if (!hit) return `no option ${JSON.stringify(want)} in ${await describe(loc)}. Options offered: ${opts.slice(0, 12).map((o) => JSON.stringify(o.label)).join(", ") || "(none)"}`;
    const picked = await loc.selectOption({ value: hit.value }, { timeout: 5000 }).catch((e) => e);
    return picked instanceof Error
      ? `could not pick ${JSON.stringify(option)}: ${picked.message.split("\n")[0]}`
      : `picked ${JSON.stringify(option)} in ${await describe(loc)}`;
  }
  // NOT A <select>, WHICH IS THE COMMON CASE ON A REAL APP. Material, Angular and every design
  // system build dropdowns from [role=listbox]/[role=combobox] with [role=option] children, and
  // selectOption throws "Element is not a <select> element" on all of them - hit on Google Groups,
  // where picking "Anyone can join" took a click on the box and a click on the option.
  await loc.click({ timeout: 5000 }).catch(() => {});
  const opt = p.getByRole("option", { name: option, exact: false });
  const n = await opt.count().catch(() => 0);
  for (let i = 0; i < Math.min(n, 8); i++) {
    const cand = opt.nth(i);
    if (!(await cand.isVisible().catch(() => false))) continue;
    await cand.click({ timeout: 5000 }).catch(() => {});
    // Confirm from the page, not from the click landing: aria-selected is the dropdown's own
    // answer, and a click that looked fine but did not register is the failure mode that matters.
    const ok = await cand.evaluate((el) => el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-checked") === "true").catch(() => false);
    return `picked ${JSON.stringify(option)} in ${await describe(loc)}${ok ? "" : " (the option did not report itself selected - check with a snapshot)"}`;
  }
  const names = await opt.evaluateAll((els) => els.slice(0, 8).map((e) => e.innerText.trim().slice(0, 40))).catch(() => []);
  return `no option matching ${JSON.stringify(option)} appeared after opening ${await describe(loc)}${names.length ? `. Options offered: ${names.join(", ")}` : ""}`;
}

/** Attach local files to a file input (or the input behind an "Upload" button). */
export async function upload(target, paths) {
  const creds = paths.find(isCredsFile);
  if (creds) return `refused: ${creds} is the credentials file fill_secret reads, and uploading it would send every value in it to this page.`;
  const p = await session();
  const loc = await locateOrExplain(target);
  if (!loc) return `no visible element matches ${JSON.stringify(target)}${missNote()}`;
  const isFile = await loc.evaluate((el) => el.tagName === "INPUT" && el.type === "file").catch(() => false);
  if (!isFile) {
    // a styled button: the real input is usually hidden next to it, or opens a chooser on click
    const chooser = p.waitForEvent("filechooser", { timeout: 5000 }).catch(() => null);
    await loc.click().catch(() => {});
    const fc = await chooser;
    if (!fc) return `${await describe(loc)} is not a file input and didn't open a file chooser`;
    await fc.setFiles(paths);
  } else {
    await loc.setInputFiles(paths);
  }
  await settle(p, 3000);
  return `attached ${paths.map((x) => x.split("/").pop()).join(", ")}`;
}

export async function press(key) {
  const p = await session();
  const before = p.url();
  await p.keyboard.press(key);
  return after(p, before, [`pressed ${key}`]);
}

/**
 * Wait for something to appear (or, with gone, to disappear). At the deadline it says which of
 * three things is true: there, still loading (requests in flight or the page still changing), or
 * absent on a page that has gone quiet.
 */
export async function wait(target, { gone = false, timeout = 10000 } = {}) {
  const p = await session();
  const end = Date.now() + timeout;
  const present = async () => {
    const loc = await locateOrExplain(target).catch(() => null);
    return !!loc;
  };
  while (Date.now() < end) {
    if ((await present()) !== gone) return gone ? `${JSON.stringify(target)} is gone` : `${JSON.stringify(target)} is there`;
    await p.waitForTimeout(250);
  }
  const quietFor = await p.evaluate(() => Date.now() - (window.__abMut || 0)).catch(() => 99999);
  if (inflight > 0 || quietFor < 800) {
    return `still loading after ${timeout / 1000}s: ${inflight} request(s) in flight, page last changed ${Math.round(quietFor)}ms ago; ${JSON.stringify(target)} ${gone ? "still there" : "not there yet"}`;
  }
  return gone ? `${JSON.stringify(target)} is still there and the page is idle` : `absent: the page is idle (no requests, no changes for ${Math.round(quietFor / 100) / 10}s) and nothing matches ${JSON.stringify(target)}`;
}

const FORWARD = /^(next|continue|proceed|save (and|&) continue|save and next|submit|done|finish|confirm|review|get started|continue to .+|next step)\b/i;

/** Press the page's forward button (Next, Continue, Submit...), preferring one in a form or dialog. */
export async function next(opts = {}) {
  const p = await session();
  const found = await p.evaluate((src) => {
    const re = new RegExp(src, "i");
    const els = [...document.querySelectorAll('button, input[type="submit"], a[role="button"], [role="button"], a')];
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
    const name = (el) => (el.innerText || el.value || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
    const hits = els.filter((el) => vis(el) && !el.disabled && el.getAttribute("aria-disabled") !== "true" && re.test(name(el)));
    const score = (el) => (el.closest("form, [role=dialog], dialog, main") ? 2 : 0) - (el.closest("nav, header, footer") ? 3 : 0) + (el.tagName === "BUTTON" || el.type === "submit" ? 1 : 0);
    hits.sort((a, b) => score(b) - score(a));
    if (!hits.length) return { none: els.filter(vis).map(name).filter(Boolean).slice(0, 15) };
    window.__abN = window.__abN || 0;
    const el = hits[0];
    return { ref: el.dataset.ab || (el.dataset.ab = "e" + ++window.__abN) };
  }, FORWARD.source);
  if (found.none) return `no Next/Continue/Submit-style button here. Buttons on the page: ${found.none.map((s) => JSON.stringify(s)).join(", ")}`;
  return click(found.ref, opts);
}

export async function back() {
  const p = await session();
  await p.goBack({ waitUntil: "domcontentloaded" }).catch(() => {});
  await settle(p);
  return snapshot();
}

/**
 * A picture the model can actually SEE, in one call.
 *
 * The old version wrote a PNG and returned "saved /tmp/x.png", which is not seeing anything: the
 * agent then had to read the file back, so every look at a page cost two round-trips and the
 * caller had to invent a path it did not want. Now the image comes back inline and `path` is
 * optional, for when a file is genuinely wanted (a report, a diff against a later shot).
 *
 * JPEG rather than PNG because the job is reading a layout, not archiving pixels: q72 is visually
 * the same at reading size and roughly a fifth of the bytes of the PNG.
 */
export async function screenshot(path, { full = false } = {}) {
  const p = await session();
  if (showsCreds(p)) throw new Error(CREDS_REFUSAL);
  // A SCREENSHOT IS A REPLY TOO. A value typed by fill_secret into an ordinary text field (an API
  // key box) is drawn on the page in plain text, and the image goes straight to the model: the
  // snapshot said "(secret)" while the picture showed the key (seen 2026-10-05). Those fields are
  // painted over, in every frame that has one. Password fields already render as dots.
  const fields = await Promise.all(p.frames().map(async (f) => {
    const l = f.locator("[data-ab-secret]");
    return { l, n: await l.count().catch(() => 0) };
  }));
  const mask = fields.filter((x) => x.n).map((x) => x.l);
  const masked = fields.reduce((a, x) => a + x.n, 0);
  const buf = await p.screenshot({ fullPage: full, type: "jpeg", quality: 72, ...(mask.length ? { mask } : {}) });
  // Say what happened to the file: a failed write used to report "also saved to" all the same.
  let saved = "";
  if (path) {
    saved = isCredsFile(path)
      ? `, NOT saved to ${path}: that is the credentials file`
      : await writeFile(path, buf).then(() => `, also saved to ${path}`, (e) => `, NOT saved to ${path}: ${String(e.message).split("\n")[0]}`);
  }
  return {
    image: buf.toString("base64"),
    mime: "image/jpeg",
    note: `${full ? "full page" : "viewport"}, ${Math.round(buf.length / 1024)} KB${masked ? `, ${masked} secret field${masked === 1 ? "" : "s"} masked` : ""}${saved}`,
  };
}

/**
 * The console, which is where a page admits what went wrong. `level` narrows to
 * "error" (errors and uncaught exceptions only) or a substring to match.
 */
export async function consoleMessages({ level, limit = 40 } = {}) {
  await session();
  let rows = consoleLog;
  if (level === "error") rows = rows.filter((r) => r.type === "error" || r.type === "pageerror");
  else if (level) rows = rows.filter((r) => r.type === level || r.text.toLowerCase().includes(String(level).toLowerCase()));
  if (!rows.length) return consoleLog.length ? `no console messages match; ${consoleLog.length} in total on this page` : "the console is clean on this page";
  const shown = rows.slice(-limit);
  const head = `${rows.length} console message${rows.length === 1 ? "" : "s"}${rows.length > shown.length ? `, last ${shown.length}` : ""}:`;
  return [head, ...shown.map((r) => `  [${r.type}] ${r.text}`)].join("\n");
}

/**
 * The network log. `failed` keeps only failures and 4xx/5xx; `thirdParty` keeps only requests to a
 * different registrable domain than the page (how you catch a tracker the page never mentions);
 * `match` is a substring of the URL.
 */
export async function network({ failed = false, thirdParty = false, match, limit = 40 } = {}) {
  const p = await session();
  const host = await p.evaluate(() => location.hostname).catch(() => "");
  // Compare the last two labels, so cdn.example.com counts as the same site as example.com but
  // aplo-evnt.com does not. Good enough without shipping a public-suffix list, with two exceptions
  // it got wrong: under a country's second level (co.uk, com.au, co.jp) the last two labels are the
  // suffix itself, so a pixel on tracker.co.uk counted as first-party on shop.example.co.uk and was
  // filtered OUT (measured 2026-10-05); and an IP address is one host, not labels to trim.
  const site = (h) => {
    if (/^[\d.]+$/.test(h) || h.includes(":")) return h;
    const p = h.split(".");
    const n = p.length >= 3 && p[p.length - 1].length === 2 && /^(co|com|net|org|gov|edu|ac|ne|or|go)$/.test(p[p.length - 2]) ? 3 : 2;
    return p.slice(-n).join(".");
  };
  let rows = netLog;
  if (failed) rows = rows.filter((r) => r.status === 0 || (r.status !== null && r.status >= 400));
  if (thirdParty) rows = rows.filter((r) => { try { return site(new URL(r.url).hostname) !== site(host); } catch { return false; } });
  if (match) rows = rows.filter((r) => r.url.toLowerCase().includes(String(match).toLowerCase()));
  if (!rows.length) return netLog.length ? `no requests match; ${netLog.length} on this page` : "no requests recorded for this page";
  const shown = rows.slice(-limit);
  const head = `${rows.length} request${rows.length === 1 ? "" : "s"}${rows.length > shown.length ? `, last ${shown.length}` : ""}:`;
  const line = (r) => `  ${r.failure ? "FAILED" : r.status === null ? "pending" : r.status} ${r.method} ${r.type === "document" ? "" : r.type + " "}${r.url}${r.failure ? ` (${r.failure})` : ""}`;
  // Third-party domains summarised too: the question is usually "who else is this page talking to",
  // and a list of 40 URLs answers it worse than a list of hosts.
  const hosts = [...new Set(shown.map((r) => { try { return new URL(r.url).hostname; } catch { return "?"; } }))];
  const tail = hosts.length > 1 ? [`hosts: ${hosts.join(", ")}`] : [];
  return [head, ...shown.map(line), ...tail].join("\n");
}

export async function js(code) {
  const p = await session();
  const v = await p.evaluate(code).catch((e) => `error: ${e.message.split("\n")[0]}`);
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return (s ?? "undefined").slice(0, 4000);
}


/**
 * DevTools "Elements" for one element: its box, the computed styles that decide whether it can be
 * seen and clicked, its attributes, and — the thing a snapshot cannot answer — whether something is
 * on top of it. `target` is a ref or description, same as click/locate.
 */
export async function inspect(target) {
  const loc = await locate(target);
  if (!loc || !(await loc.count().catch(() => 0))) return `no element matches ${JSON.stringify(String(target))}`;
  const info = await loc.first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const keys = ["display", "position", "visibility", "opacity", "z-index", "color", "background-color", "font-size", "font-weight", "cursor", "pointer-events", "overflow"];
    const computed = {}; for (const k of keys) { const v = cs.getPropertyValue(k); if (v) computed[k] = v; }
    // A FIELD'S VALUE CAN BE A SECRET, and inspect printed it twice: as the element's text, and as
    // its value attribute where the page mirrors one (React does). On 2026-10-05 inspecting a field
    // fill_secret had just filled returned the key itself, for a password field too. Same rule as
    // the snapshot: a secret or password field says (secret), never what is in it.
    const secret = el.dataset?.abSecret === "1" || (el.tagName === "INPUT" && el.type === "password");
    const attrs = {}; for (const a of el.attributes) attrs[a.name] = secret && a.name === "value" ? "(secret)" : a.value.length > 120 ? a.value.slice(0, 120) + "…" : a.value;
    let covered = null;
    if (r.width && r.height) {
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (top && top !== el && !el.contains(top) && !top.contains(el))
        covered = top.tagName.toLowerCase() + (top.id ? "#" + top.id : "") + (typeof top.className === "string" && top.className ? "." + top.className.trim().split(/\s+/)[0] : "");
    }
    return {
      tag: el.tagName.toLowerCase(),
      text: secret ? (el.value ? "(secret)" : "") : (el.innerText || el.value || "").replace(/\s+/g, " ").trim().slice(0, 120),
      box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      inViewport: r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0,
      computed, attrs, covered,
    };
  }).catch((e) => ({ error: e.message.split("\n")[0] }));
  if (info.error) return `could not inspect: ${info.error}`;
  return [
    `<${info.tag}>${info.text ? ` "${info.text}"` : ""}`,
    `box: ${info.box.w}×${info.box.h} at (${info.box.x},${info.box.y})${info.inViewport ? "" : "  — OFF-SCREEN"}`,
    info.covered ? `⚠ covered by <${info.covered}> at its centre — a click may hit that instead` : "not covered at its centre",
    "computed: " + Object.entries(info.computed).map(([k, v]) => `${k}:${v}`).join("; "),
    "attributes: " + (Object.keys(info.attrs).length ? Object.entries(info.attrs).map(([k, v]) => `${k}="${v}"`).join(" ") : "(none)"),
  ].join("\n");
}

/**
 * DevTools "Performance" in one call: navigation timing, first paint, Core Web Vitals (LCP/CLS,
 * captured live since navigation) and the weight of the page (request count + bytes transferred).
 */
export async function metrics() {
  const p = await session();
  const m = await p.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0] || {};
    const fcp = (performance.getEntriesByType("paint").find((e) => e.name === "first-contentful-paint") || {}).startTime;
    const res = performance.getEntriesByType("resource");
    const bytes = res.reduce((a, x) => a + (x.transferSize || 0), 0);
    const v = window.__abVitals || {};
    const ms = (x) => (x ? Math.round(x) : null);
    return {
      ttfb: ms(nav.responseStart), fcp: ms(fcp), lcp: v.lcp || null,
      domContentLoaded: ms(nav.domContentLoadedEventEnd), load: ms(nav.loadEventEnd),
      cls: v.cls != null ? Math.round(v.cls * 1000) / 1000 : null,
      requests: res.length, transferKB: Math.round(bytes / 1024),
    };
  }).catch((e) => ({ error: e.message.split("\n")[0] }));
  if (m.error) return `could not read metrics: ${m.error}`;
  const t = (x) => (x == null ? "n/a" : `${x}ms`);
  return [
    `TTFB ${t(m.ttfb)} · FCP ${t(m.fcp)} · LCP ${t(m.lcp)} · DOMContentLoaded ${t(m.domContentLoaded)} · load ${t(m.load)}`,
    `CLS ${m.cls == null ? "n/a" : m.cls} · ${m.requests} requests · ${m.transferKB} KB transferred`,
  ].join("\n");
}


/**
 * The "repeater": send an HTTP request with the browser's CURRENT session and cookies, and return
 * the raw response — status, headers, body. Replay a request the page made, or tweak one (change a
 * param, a header, the method) and read exactly what the server sends back, without going through
 * the DOM. Uses the live context, so anything you're signed into, this is signed into too. For
 * testing endpoints you are authorised to test.
 */
export async function request(method, url, { headers = {}, body } = {}) {
  const p = await session();
  const opts = { method: String(method || "GET").toUpperCase(), headers, timeout: 30000, failOnStatusCode: false, maxRedirects: 5 };
  if (body != null && opts.method !== "GET" && opts.method !== "HEAD") opts.data = body;
  let r;
  try { r = await p.context().request.fetch(url, opts); }
  catch (e) { return `request failed: ${String(e.message).split("\n")[0]}`; }
  const hdrs = r.headers();
  let text = ""; try { text = await r.text(); } catch { text = "(binary or unreadable body)"; }
  const bodyOut = text.length > 3000 ? text.slice(0, 3000) + `\n…(${text.length} bytes total)` : text;
  const hdrLines = Object.entries(hdrs).slice(0, 30).map(([k, v]) => `${k}: ${v}`).join("\n");
  return `${opts.method} ${url}\n→ ${r.status()} ${r.statusText() || ""}\n${hdrLines}\n\n${bodyOut}`.trim();
}

// RAW DEVTOOLS. Everything else here is a curated view of the browser; this is the escape hatch to
// the Chrome DevTools Protocol itself. Send any CDP method with its params and read the raw result
// -- Network.*, DOM.*, CSS.*, Emulation.*, Debugger.*, Accessibility.*, Runtime.*. The session is
// per page and kept alive in a WeakMap, so a domain enabled on one call is still enabled on the
// next. Command/response only: it does not stream CDP events (use network/console/the logs for
// those). Chromium only -- newCDPSession speaks the DevTools protocol, which Firefox and WebKit do not.
const cdpSessions = new WeakMap();
export async function cdp(method, params = {}) {
  if (!method || typeof method !== "string" || !method.includes(".")) {
    return 'cdp needs a method like "Network.enable", "DOM.getDocument" or "Runtime.evaluate"';
  }
  const p = await session();
  let s = cdpSessions.get(p);
  if (!s) {
    try { s = await p.context().newCDPSession(p); cdpSessions.set(p, s); }
    catch (e) { return `cdp needs Chromium (newCDPSession failed: ${String(e.message).split("\n")[0]})`; }
  }
  let res;
  try { res = await s.send(method, params || {}); }
  catch (e) { return `cdp ${method} failed: ${String(e.message).split("\n")[0]}`; }
  const out = JSON.stringify(res) ?? "undefined";
  return `${method} ->\n${out.length > 4000 ? out.slice(0, 4000) + `\n...(${out.length} bytes total)` : out}`;
}

/**
 * SEVERAL ACTIONS, ONE CALL. A five-step flow (open, fill, pick, submit, wait) cost five round-trips,
 * and the round-trip is the slow part, not the browser. A reader asked for exactly this on
 * 2026-10-14: better at "chaining multiple actions together smoother".
 *
 * Each step runs only after the one before it worked. The first failure stops the run and names the
 * step, so a half-done flow is never reported as done. A failure here is either a thrown error or
 * one of the actions' own "didn't happen" answers (no element matched, absent after waiting...),
 * which they return as text rather than throw, so this reads them the same way a caller would.
 * One line per step; read, js and snapshot steps keep their full answer, because that answer is
 * the point of the step; the run ends with the page as it was left.
 */
const STEP_FAILED = /^(?:no visible (?:element|dropdown|field) match|no tab matches|no Next\/Continue\/Submit|fill needs|nothing (?:to fill|was filled)|still loading after|absent:|error:)|no visible field matched:|found but would not take text|is still there and the page is idle|not ours to close/m;
const KEEP_WHOLE = new Set(["read", "js", "snapshot"]);

async function runStep(s) {
  switch (s.do) {
    case "open": return open(s.url);
    case "click": return click(s.target, { snap: false, confirm: s.confirm });
    case "fill": return fill(s.target, s.value, { submit: s.submit, fields: s.fields });
    case "type": return type(s.target, s.value, { submit: s.submit, clear: s.clear, delay: s.delay });
    case "fill_secret": return fillSecret(s.target, s.key);
    case "select": return select(s.target, s.option);
    case "upload": return upload(s.target, s.paths || []);
    case "press": return press(s.key);
    case "wait": return wait(s.target, { gone: s.gone, timeout: (s.seconds || 10) * 1000 });
    case "next": return next({ snap: false });
    case "back": return back();
    case "tabs": return tabs({ to: s.to });
    case "js": return js(s.code);
    case "read": return read({ find: s.find || "", chars: s.chars || 3000 });
    case "snapshot": return snapshot({ find: s.find, scope: s.scope, limit: s.limit });
    default: throw new Error(`unknown step "${s.do}"`);
  }
}

export async function steps(list, { snap = true } = {}) {
  if (!Array.isArray(list) || !list.length) return "steps needs a non-empty list of steps";
  const lines = [];
  const firstLine = (s) => String(s ?? "").split("\n").find((l) => l.trim()) || "done";
  const end = async (tail = "") => lines.join("\n") + tail + (snap ? "\n\n" + (await snapshot({ limit: 40 })) : "");
  for (const [i, s] of list.entries()) {
    const label = `${i + 1}/${list.length} ${s.do}`;
    let out;
    try {
      out = await runStep(s);
    } catch (e) {
      lines.push(`${label}: FAILED, ${String(e.message || e).split("\n")[0]}`);
      const left = list.length - i - 1;
      return end(`\nstopped at step ${i + 1} of ${list.length}; ${left} later step${left === 1 ? "" : "s"} did not run`);
    }
    const text = String(out ?? "");
    if (STEP_FAILED.test(text)) {
      lines.push(`${label}: FAILED, ${firstLine(text)}`);
      const left = list.length - i - 1;
      return end(`\nstopped at step ${i + 1} of ${list.length}; ${left} later step${left === 1 ? "" : "s"} did not run`);
    }
    lines.push(KEEP_WHOLE.has(s.do) ? `${label}:\n${text.length > 4000 ? text.slice(0, 4000) + "\n…" : text}` : `${label}: ${firstLine(text)}`);
  }
  return end();
}
