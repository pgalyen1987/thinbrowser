# Changelog

Every entry says what was wrong, because that is the useful half. Numbers are from
`npm run bench` on the day, against the snapshot Playwright's MCP server sends.

## 1.0.0 (2026-12-08)

1.0 because the thing this exists for now works on both engines it claims to support, the blind
spot that made it look incapable is gone, and the failure that made its answers untrustworthy
announces itself instead of hiding. Nothing here is new surface: it is four things that were
already supposed to work.

(0.11.0 was tagged but never published; npm went from 0.10.0 to this.)

- **A modal in an iframe no longer reads as an empty page.** `settle` watched the main frame,
  because the mutation observer and the request hooks belong to the main document -- so a click that
  opened a cross-origin modal settled instantly and wrongly. The main frame WAS quiet; all it had
  done was add an overlay div. Measured on a Jobvite application form: `click("Apply Now")` answered
  with a snapshot whose entire content was `overlay: "" covers 99% of the screen`, while the
  five-step form inside the iframe took another nine seconds to arrive. The honest reading of that
  reply is "I am blind", and an afternoon went into working around a capability that had been there
  the whole time. A loading child frame is now waited for (up to 6s, exiting the moment it is done)
  and then **named** rather than dropped in silence, because "wait and ask again" is a different
  instruction from "there is nothing here". A frame that was never given a `src` -- the ad-slot
  pattern, written into by script -- is not waited for, or every click on an ad-heavy page would pay
  that budget; there is a test that measures exactly that. **Which frames those are is decided by
  the `src` attribute, not by the frame's url,** and that distinction is the whole fix: Chromium
  reports a script-written frame as `about:blank`, so gating on the url looked correct, while
  Firefox reports that same frame as the PARENT's url -- so the readyState branch ran, found
  `loading` (a `document.write` with no `close()` leaves the document open for good) and waited out
  the entire budget. Measured at **6.4 seconds per action on Firefox against 0.3 on Chromium**,
  before the fix, and 0.35 after. An earlier probe missed it because it built the page with
  `setContent`, where the page's own url is `about:blank` too and the two engines look identical.
- **A description reaches into frames.** `locate` used page-level `getByRole`, which does not pierce
  an iframe, so anything inside a modal, a payment form or an embedded application could be
  addressed only by a ref dug out of snapshot text by hand. Every step of that same application
  form cost exactly that. The page is searched first and each child frame after, so no target that
  used to resolve resolves differently, and the reply says which frame matched -- without that, a
  caller cannot address the frame's other elements, which are spelled `f1e3`.
- **`TB_CDP=auto` finds the port instead of being told it, and a failed attach is no longer
  whispered.** The expensive version of this bug: configured for 9222 while Chrome listened on
  9224, so every attach failed, every session fell back to a signed-out profile, and the only
  warning went to the MCP server's stderr -- where no agent reads. Sign-in pages then refused that
  fallback browser for looking automated, and the conclusion drawn was "Google blocks automation"
  rather than "the port is wrong". Weeks of work were done signed out while every reply looked
  normal. `auto` tries 9222, 9224 and 9333 and checks each is really a browser before connecting; a
  number nobody keeps in sync cannot go stale. Attach failures, fallbacks and profile substitutions
  now ride back in the reply itself.
- **Firefox can reach your logins.** It could not before, at all: attaching is Chromium-only, so
  `TB_BROWSER=firefox` meant a browser with an empty cookie jar and no way to fill it, and anything
  behind a login was simply unreachable. Firefox's way in is the profile rather than the process, so
  `TB_FIREFOX_PROFILE=default` copies the session out of a real profile and starts Firefox on the
  copy -- 0 cookies before, 995 across 209 hosts after, on the machine this was written on. A copy
  because Firefox takes an exclusive lock on a live profile, and because this tool's writes have no
  business in the browser you use. `default` resolves to the profile Firefox would actually open,
  which is not always the one flagged `Default=1`: an `[Install...]` block pins one, and on the test
  machine the flagged profile was an empty 8KB shell while the pinned one held all 995 cookies.
  **Cookies, saved logins and permissions come across; a session kept only in `localStorage` does
  not**, so a site that works that way still looks signed out.
- **A profile another process has open no longer kills the session.** Firefox refuses to open a
  profile that is already open; Chromium tolerates it. That difference is why the Firefox suite was
  flaky where the Chromium one was green -- `node --test` runs its files in parallel and they shared
  one profile -- and it hits real use just as hard: an unattended run beside an interactive session
  died with `Firefox is already running, but is not responding`, a message about a browser the
  caller never started and cannot go and close. A locked profile now falls back to a numbered one
  and **says so**, because a separate profile does not have the logins the shared one does, and an
  unannounced substitution like that is the same class of bug as the silent CDP fallback above.
  Numbered rather than per-process so the directories are reused instead of accumulating one per
  run. Measured with five simultaneous sessions: all five got a browser, three of them on the
  fallback.
- **A launch failure names its own fix.** A Firefox that crashes leaves a `lock` symlink pointing at
  a dead process id inside *Playwright's install directory*, and Playwright validates dependencies
  by stat-ing every file there -- so one dangling link fails the launch with a bare `ENOENT` about a
  file nobody has heard of. Firefox was unlaunchable on the development machine from 2026-10-05 to
  2026-12-08 for precisely that: two months in which the engine looked broken, `playwright install`
  exited 0 without fixing it, and the error named no remedy. One `rm` fixed it. That case, and a
  missing browser binary, now come back saying what to run.
- **The suite is green on both engines for the first time in a month.** CI had failed every run
  back to 2026-11-09, so "all three engines run the whole suite in CI" was a statement of intent.
  Four of the Firefox failures were the bugs above; the rest were the suite lying about itself:
  `test/cdp.test.mjs` says in its own comments that it needs a Chromium *however `TB_BROWSER` is
  set*, and never said so to the module -- which reads `TB_BROWSER` once at import -- so on the
  Firefox job all six of its attach tests launched Firefox, correctly declined to attach, and went
  red about a thing that was never attempted. And the `cdp` tool is Chromium-only by design and
  says so politely on another engine; its two tests asserted the success text regardless of engine,
  turning that correct refusal into two more red tests. Both now skip or force the engine they
  actually need.
- Fixed: the plugin manifests shipped a version behind the package, and the MCP server's tool list
  had grown `cdp` and `type` without the test that guards it being told.

## 0.11.0 (2026-12-06)

Two escape hatches a live bug-bounty session kept reaching for and not finding.

- **`type` -- real per-key typing.** `fill` sets a value and fires one input event: right and fast
  for almost every field. But a masked input, a search box that reacts only to keypresses, or a
  submit button gated on genuine keydown/keyup events needs the keys pressed one at a time, and
  there was no way to ask for that short of a `press` per character. `type` does it with
  `pressSequentially`, clears the field first (unless `clear:false`), and presses Enter on `submit`.
  `fill` is unchanged and stays the default -- `type` is slower (a round of events per character),
  for the minority of fields `fill` can't satisfy. Also a `steps` action.
- **`cdp` -- raw Chrome DevTools Protocol.** `inspect`, `metrics`, `console`, `network` and
  `request` are curated views; everything else DevTools can do had no door -- so getting, say, the
  accessibility tree or a geolocation override meant it couldn't be done at all. `cdp` sends any CDP
  method with its params (Network.*, DOM.*, CSS.*, Emulation.*, Debugger.*, Accessibility.*,
  Runtime.*) and returns the raw result. The session is per page and kept alive, so a domain you
  enable stays enabled. Command/response only -- it does not stream CDP events (use network/console
  for those). Chromium only.

Both are covered in `test/type-cdp.test.mjs`, which skips loudly where Chromium cannot launch.

## 0.10.0 (2026-11-03)

Web components. Both faults have a test in `test/shadow.test.mjs` that failed before the fix, on a
fixture whose only controls live inside an open shadow root — which is how YouTube, large parts of
Google's own apps, Salesforce Lightning and anything built on Lit, Polymer or Stencil are built.
The snapshot is byte-identical on pages with no shadow root (579 and 1,748 characters on the two
fixtures measured, before and after), so none of the size figures move.

- **A page built from web components snapshotted as half-empty.** `collect` gathered elements with
  `querySelectorAll`, which does not descend through a shadow boundary, so every control inside an
  open shadow root was absent: not listed, given no ref, and therefore unaddressable. It did not
  read as "there is more here you cannot see" — it read as "this control does not exist", which is
  indistinguishable from a page that failed to render, and sends a caller hunting for a selector
  that was never going to appear. It now walks the tree and steps into each open `shadowRoot` at
  its host's position, so shadow content is listed in document order where a reader expects it.
  Descendants only, as `querySelectorAll` was. A CLOSED root returns null from `.shadowRoot` and
  nothing can reach inside it; that limit is left standing rather than papered over, and a test
  pins that it stays honest.
- **Clicking a control inside a web component hid the whole component, and still said it worked.**
  `clearPath` asks what is under the target's centre point and moves it aside if it is something
  else. But `elementFromPoint` does not pierce a shadow root — it returns the HOST — and
  `host.contains(itsOwnShadowChild)` is false, so all three "that is my own target or its ancestor"
  guards missed and the host was taken for an overlay sitting on the target. It got
  `visibility: hidden !important`, which hid the button that was about to be pressed. The click then
  succeeded through the DOM-click fallback and reported success, so nothing looked wrong until the
  NEXT call found an invisible component and spent Playwright's full 30 s default waiting for it:
  the damage surfaced one call late, as a field that would not fill. The hit test now descends
  through open shadow roots to the element actually under the point, and ancestry is compared
  through hosts as well as parents — which the fixed/sticky search needed too, since a
  component-based cookie bar keeps its `position` on the host, unreachable from inside the shadow
  tree by `parentElement` alone. Found by the first fix: once the snapshot could see shadow
  controls, driving one exposed this immediately.
- **A consent bar that was itself a web component got hidden instead of accepted, and the consent
  was never given.** When a cookie bar is a custom element, the Accept button the site provides
  lives in the host's own shadow root, and the dismiss search used `layer.querySelectorAll`, which
  cannot see through a shadow boundary. So the polite path — press the button that is there — was
  skipped and the bar was given `visibility: hidden` instead. That clears the path, so nothing
  looked broken and no reply said anything was wrong; but the site had no record of any consent, so
  it was free to serve the bar again on the very next navigation, and a run would hide a fresh copy
  on every page it visited while never getting the cookie that would have stopped it. The search
  now descends open shadow roots the same way the snapshot's walker does, scoped to the layer and
  descendants-only, so the layer is never mistaken for its own dismiss button. The non-shadow path
  is unchanged and still covered by the older cookie-bar/chat-widget test.

## 0.9.0 (2026-10-22)

From a bug hunt on 2026-10-05, plus one fault found in use on 2026-10-22. Each item has a test in
`test/hunt.test.mjs`, `test/mcp.test.mjs` or `test/cdp.test.mjs` that failed on 0.8.1.

- **Asking for Firefox could drive Chrome, silently.** `connectOverCDP` speaks Chromium's protocol
  and Playwright's Firefox and WebKit builds do not, but the attach ran whatever `TB_BROWSER` said.
  With `TB_BROWSER=firefox` and `TB_CDP` both set it attached to the Chromium answering the port, so
  a caller who asked for Firefox got `HeadlessChrome` and was never told — and the fallback advice,
  "start Chrome with `--remote-debugging-port`", can never help a Firefox run. Attaching is now
  Chromium-only, the engine you asked for is the engine you get, and the reason is printed. Found
  the slow way: an afternoon spent trying to reach a Firefox extension through a tool that was
  quietly in Chrome. The README said each engine keeps its own profile; it did not say attaching
  cannot work for two of them, which is the part that matters.
- **New: `steps`** runs a list of actions in one call and stops at the first failure.
- **New: the attached session reconnects** when the Chrome it is attached to restarts.

- **A secret reached the conversation through side doors.** In a `contenteditable` field the text
  is the value, so `fill_secret`'s own reply named the field by the key (`filled div "<key>"`), and
  the snapshot and `read` quoted it. `inspect` printed a field's value as its text and again as a
  mirrored `value` attribute, so inspecting a field `fill_secret` had just filled returned the key
  itself, for a password field too. And `screenshot` drew a key typed into an ordinary text box in
  plain text, in the image the model receives. All of these now show `(secret)` or paint the field
  over. `open` on the credentials file returned every value in it, and
  `upload` would have posted it; both refuse now, a tab that reaches the file another way is not
  snapshotted, read or pictured, and a screenshot will not overwrite it.
- **`solve` could never use the time it offered.** It gives a person 180 s by default, and the call
  ceiling cut it off at 120 s with "the page may be stuck". `solve`, `wait` and `downloads` now get
  the seconds they were asked for, plus a margin. Its switch to the real Chrome binary never took
  effect (the channel is read once at load) and is gone rather than wired up.
- **`confirm: true` outlived its click.** When the click raised no confirm, the permission stayed
  armed and the next confirm anything raised was accepted, a "Delete everything?" included.
- **Clicking inside an iframe hid the frame's other controls.** The overlay check measured the
  point against the main page and looked it up inside the frame.
- **`tabs to` could describe the wrong tab.** A popup landing mid-switch took over, which is what
  turned the WebKit CI run red on 2026-10-05.
- **`fill` with no value typed the word "undefined"** and called it filled. A batch with a field
  that would not take text spent 30 s on it and then listed it as both filled and missing; a batch
  submit said "pressed Enter" when it had pressed nothing.
- **A misspelt `<select>` option took a minute to report** (two 30 s waits). It now answers in
  seconds and lists the options.
- **`network({ thirdParty })` missed trackers on country domains**: on `shop.example.co.uk`, a
  pixel on `tracker.co.uk` counted as first-party.
- **`screenshot` said "also saved to" a path it had failed to write.**
- **Two downloads with the same name kept one file.** The second `report.csv` replaced the first on
  disk while `downloads` listed both; the folder outlives the session, so an older file went the
  same way. A newcomer is numbered now, `report (1).csv`, as a browser would.
- **`'button "Save"'` pressed an earlier "Save draft".** The exact-name pass was a substring match
  like the fallback after it, so it never ran. It is exact now; the fallback is unchanged.
- **`snapshot` with a CSS `scope` containing quotes** (`form[name="login"]`) threw "not a valid
  selector" from a ref lookup that ran first, unescaped.
- `cli/attach.mjs` ignored `TB_CDP`, although the README said it did the same thing.
- The first-run message said it was installing `@modelcontextprotocol` (a scope, not a package).
- The browser tests wrote `report.csv` into the real `~/.cache/thinbrowser/downloads`, over any
  file of that name someone had downloaded there. They use a temp folder now.
- Docs: the README said WebKit was both untested and passing, told you to use `js` to read prose
  (there is `read`), and repeated a sentence; the plugin listing still said "Agent Browser".
- CI ran on pushes to `master`, which stopped existing when the default branch became `main`, so
  0.8.0 and 0.8.1 were never tested on push.
- `package.json` now carries `mcpName`, which the MCP registry requires before it will list an npm
  server.

## 0.8.1 (2026-10-04)

- **A hung page meant a hung agent.** On 2026-09-29 one call never answered and used up a whole
  50-minute unattended run. Every tool call now has a ceiling (`TB_CALL_TIMEOUT` seconds, default
  120) and returns an error the caller can act on. The browser operation itself is not cancelled.
- **`TB_CDP` could not be left set.** Attaching threw whenever the Chrome it pointed at was not
  running with its debug port open, so the variable had to be switched on and off by hand. A failed
  attach now falls back to thinbrowser's own browser and says so on stderr; `TB_CDP_STRICT=1`
  keeps the hard failure.

Attached mode (`TB_CDP`) in someone's real Chrome, found while overnight agents shared the owner's
browser on 2026-09-29/30:

- **Losing our tab handed us one of theirs.** Shutting our own tab with `tabs shut` made the last
  tab in the browser "the one being driven", and a tab closed from outside fell back to the first
  live tab. In a real Chrome both are the person's, so the next `open()` navigated their tab and
  `close()` shut it. Seen live: shutting an itch tab left the owner's Chrome Web Store tab marked `*`.
  thinbrowser now remembers the tabs it opened (and popups they opened). It falls back only to one
  of those or a new one. After shutting its last tab it drives nothing and says so, and listing
  tabs no longer opens one.
- **A blank tab was taken as "nobody's".** With no tab of its own, a session reused any tab on
  `about:blank`, but every agent that opens a tab holds a blank one for a moment before its first
  navigation. Seen live: an overnight block took the main session's new Gmail tab in that moment,
  both navigated it, and the block then drove it as its own. A session now always opens its own
  tab. The cost is that a process that exits without `close()` can leave an empty tab behind.
- **A tab opened by one of theirs was followed** when `tabs to` had switched to their tab to read
  it, so a compose window or sign-in popup became ours to navigate and close. Only tabs opened by
  our own tabs are followed now.
- **`close()` shut whatever tab was current**, including one of theirs reached with `tabs to`. It
  now closes only our own tabs, and switching to someone else's tab says it is not ours.
- **A tab someone opened while we had none was adopted as our popup** (no opener on either side
  compared equal). Found while writing the fix above, before it shipped.
- **Switching back to a tab re-registered its listeners**, so every dialog on it was answered twice.
- **A frozen background tab hung `tabs`** until the 120s call ceiling (twice in one night). Each
  tab now gets 1.5s, and a silent one is named from Chrome's own record and marked "not responding".
- **Every attached connection adopted every new tab in the browser**, so another agent's (or the
  person's) new tab became ours. Only popups from our own page are followed now.

## 0.8.0 (2026-09-29)

- New tools: `inspect` (an element's box, computed styles, and what covers it), `metrics`
  (TTFB, FCP, LCP, CLS) and `request` (replay or edit an HTTP call with the live session).
- The package metadata still carried the old name in places after the rename to thinbrowser.
- This entry was missing until 0.8.1.

## 0.7.3

- **A control whose accessible name pointed at a missing or empty node came back nameless.**
  `aria-labelledby` and `label[for=…]` were trusted even when they resolved to nothing — a typo in
  an id, or a label node rendered conditionally and then removed — so the snapshot returned an empty
  name (`[e1] button ""`), leaving a control an agent could neither read nor address by name when the
  element's own visible text or placeholder was sitting right there (it even leaked into the prose
  tail). When the reference resolves to an empty string the name now falls through to the element's
  own text, the way the wrapping-`<label>` case already did; a reference that *does* resolve still
  wins, so a button labelled by a separate heading is unchanged. Found by reading the fallback chain.
  Benchmark re-run and unchanged — the five pages resolve their references, so the snapshot format
  did not move on them.

## 0.7.2

- **A navigation that failed came back wearing the previous page.** When `open()`'s `page.goto`
  threw — a URL that is really a file download (a PDF, a CSV, a zip) aborts the navigation, and an
  invalid or dead URL is rejected outright — the browser stayed on whatever it was already showing,
  and `open()` appended a full snapshot of *that* page anyway. So opening a PDF answered with the
  last site's form, its refs and its "login page" flag under the URL you had just asked for, and an
  agent would go on to fill a login form belonging to a page it never left. `open()` now, on a thrown
  navigation, says what failed, names a download for what it is, and states where the browser really
  still is — and shows no snapshot, because no new page loaded to describe. An HTTP 403/404 is
  unchanged: it resolves with a response rather than throwing, so a served block or error page still
  comes back with its content, which is where that belongs. Found by dogfooding: opening a `.pdf`
  returned the previous site's block page as though it were the PDF. Benchmark re-run and unchanged
  (this is the error path; the snapshot format did not move).

## 0.7.1

- **A `mailto:` or `tel:` link read as an ordinary link, so an agent would click it and get nothing.**
  Those schemes do not navigate — in a headless browser the click opens no mail client and no dialer,
  it is a dead action, and the real move is to read the address off the label. The snapshot now marks
  them, `[e6] "Email the studio" → email` and `… → phone`, so the agent knows not to click into a void.
  External `http(s)` links are left unmarked on purpose: they *do* navigate, so a click still works, and
  flagging every one of them measured **+5%** on the benchmark (44.1x → 41.9x) whose ratio the README,
  the landing page and the store listing all quote — that is a positioning change, not a bug fix.
  Found by dogfooding: a page's `mailto:` contact link looked identical to a real page link. Benchmark
  re-run after the change: unchanged at **44.1x** (mailto/tel are ~absent on the five pages).

## 0.7.0

Both of these were found by the directory's own validator during submission, which saw things no
test here would have.

- **A top-level `bin/` directory made the plugin uninstallable on Cowork and the Claude web,
  desktop and mobile apps** — most of the reach, lost to a directory name. It is `cli/` now. npm's
  `bin` field can point anywhere, so nothing about the `npx` entry point changed.
- **No icon.** The artwork existed in `art/` but the directory looks in the manifest or
  `.claude-plugin/icon.*`, so the listing would have fallen back to a GitHub avatar. The icon is
  where it is looked for, and named in `plugin.json`.

## 0.6.1

- **WebKit runs on distros that are not Ubuntu 24.04.** `npx playwright install-deps webkit`
  apt-gets Ubuntu package names that do not exist on Kali or Debian testing (`libicu74`,
  `libjpeg-turbo8`). `cli/webkit-deps.mjs` fetches just the shared objects WebKit actually links and
  puts them in the bundle's own lib directory — no sudo, nothing outside `~/.cache`. Symlinking a
  newer ICU does not work: its symbols carry the major version, so the library loads and every
  symbol is missing. All 25 browser tests now pass on WebKit, so all three engines are verified.
- The first version of that installer probed `WebKitWebProcess`, which does not link ICU —
  `MiniBrowser` does — so it reported "nothing to do" about a WebKit that could not start. Its
  verdict is now a real launch rather than an `ldd` listing.

## 0.6.0

- **`read`**: the page as prose with the navigation stripped, in slices for a long page. "Not a
  reader" had been a gap with a workaround (the `js` escape hatch) rather than a feature. `find`
  returns a window **centred** on the phrase; snapping to a fixed slice grid cut the match in half
  whenever it straddled a boundary.
- **`downloads({ waitSeconds })`**: a download lands after the click returns, so asking immediately
  usually found nothing.
- **`TB_CDP` finally has a test**, which was overdue — it is the answer to every site that refuses
  an automated browser, and it had shipped untested because it was built last.

## 0.5.1

- `solve` cannot beat Cloudflare's strict mode and now says so. Measured on claude.ai: 170 seconds
  of a person clicking, headed, and again with the real Google Chrome binary — still challenged.
  Telling someone to try again wastes another three minutes on something that cannot work, so it
  names what is happening and gives the instruction that does (`TB_CDP`).
- `TB_CHANNEL=chrome` uses the installed Google Chrome rather than Playwright's build. Worth having
  for fidelity; measured, it makes no difference to bot protection, and the README says so.

## 0.5.0

- **`solve`**: reopens a blocked page in a visible window and waits while the person at the keyboard
  clears the challenge. A CAPTCHA asks whether a human is present; if one is, they can answer it.
  The persistent profile keeps the cookie, so later runs go through headless. It refuses honestly
  when it cannot help rather than wasting someone's time.

## 0.4.3

- A bot wall named only in the page **title** is caught. Cloudflare's interstitial on claude.ai puts
  "Just a moment..." in the title and only "Performing security verification" in the body, so a
  body-only check read it as an ordinary page. Third miss from this detector, all found by hitting
  them during real work.

## 0.4.1

- A politely worded CAPTCHA is still a wall. DuckDuckGo answers a suspected bot with "bots use
  DuckDuckGo too… select all squares", which matched none of the shipped phrasings — so it
  snapshotted as an ordinary page and an empty search read as "no matches".

## 0.4.0

- **iframes**: child frames are collected, refs prefixed `[f1e3]`, cross-origin frames named as
  unreadable rather than dropped. This was the worst gap because it was silent — a card form or a
  consent dialog made the page look *empty* rather than look wrong.
- **tabs**: list, switch by index or URL, close one. A link that opened a tab used to be a dead end.
- **downloads**: saved to disk and listed. The browser discards them unless something asks, so
  "Export CSV" did nothing at all.
- **`TB_CDP`**: attaches the whole server to a browser already running and signed in. `close`
  detaches instead of shutting it down.
- **Firefox**: `TB_BROWSER=firefox`, its own profile directory, whole suite passing.
- Diff replies after an action (`changed: +2 -2, 17 unchanged`). Measured: 1.7x cheaper across a
  click-heavy task and **nothing at all** on form filling, because `fill` already answers in twenty
  characters. `bench/session.mjs` prints both; a benchmark that only shows the flattering task is
  not one.
- The diff had a bug caught by writing its test: the baseline was read *after* the fresh snapshot had
  overwritten it, so every action answered "the page is unchanged" however much had moved.
- `npm test` was exiting 1 while every assertion passed — the smoke file needed longer than the
  script's 60s timeout.
- **37.2x → 44.3x smaller**, by deleting waste rather than showing less: the word "link" was 12.4% of
  every snapshot (88 of 103 elements on Wikipedia), and the prose tail duplicated headings the page
  had already given.

## 0.2.1

- `package.json` still said `"license": "SEE LICENSE IN LICENSE"` after the core went MIT, so npm
  advertised a bespoke licence for an MIT project. That is the field people filter on.
- The launcher re-installed 96 packages it already had: it looked for `<root>/node_modules/<pkg>`,
  but npm hoists dependencies to the installing project's top level.

## 0.2.0

- First public release. Compact snapshots, stable refs, overlay-proof clicks, three-state `wait`,
  `fill_secret`, ARIA dropdowns, ambiguity reporting, `console` and `network`, inline `screenshot`,
  bot-wall naming, and the benchmark.
- **The benchmark was measuring the wrong thing and undersold the product by half.**
  `ariaSnapshot()` is not what Playwright's MCP server sends — it omits the `[ref=e1]` annotations
  MCP adds, which are most of the bytes. Against the real format the ratio was 37.6x, not 19.9x.
