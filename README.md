# thinbrowser

[![test](https://github.com/pgalyen1987/thinbrowser/actions/workflows/test.yml/badge.svg)](https://github.com/pgalyen1987/thinbrowser/actions/workflows/test.yml)

A browser an agent can actually drive, as an MCP tool set over Playwright.

[rebelstudiossoftware.com/thinbrowser.html](https://rebelstudiossoftware.com/thinbrowser.html)

**Measured against what Playwright's own MCP server sends a model, on five live pages: 43.5x
smaller.** One Wikipedia article is 241,988 characters there and 3,877 here. Speed is about on par and swings with the network, so the size figure — not speed — is the one to hold us to. Run `npm run bench` and check it
yourself — that is what the benchmark is for.

Playwright was built to test pages you wrote, where you already know the selectors. An agent is
working pages it has never seen, and the friction is different: the page description is too big to
read, the element reference goes stale, a cookie bar eats the click, and "not found" is
indistinguishable from "not loaded yet".

## Install

It is an MCP server, so it is not tied to one model or one editor — any MCP client can run it.

```
claude mcp add thinbrowser -- npx -y thinbrowser
```

Any other MCP client: run `npx -y thinbrowser` as a stdio server.

```json
{ "mcpServers": { "thinbrowser": { "command": "npx", "args": ["-y", "thinbrowser"] } } }
```

As a Claude Code plugin:

```
/plugin marketplace add pgalyen1987/thinbrowser
/plugin install thinbrowser
```

The first run fetches the Chromium build Playwright drives, once, and says so on stderr (never on
stdout, which is the protocol channel).

## What it fixes

Each row is a thing that cost us time first, then got a tool.

| Friction | What it does instead |
| --- | --- |
| Whole-page accessibility dumps flood the context | `snapshot`/`open` return a compact outline: headings, forms and dialogs as groups, each interactive element as `[e12] button "Next" (disabled)`, navigation and footers collapsed to six links and a count, then 400 characters of page text. Measured 43.5x smaller than the snapshot Playwright's MCP server sends (2.6x to 63.2x per page); `npm run bench` reproduces it. |
| Element refs go stale after a re-render | Refs live on the element (`data-ab`), so a button keeps `e12` across snapshots for as long as it exists. Targets can also be `'button "Next"'` or a field label. |
| Cookie bars and chat bubbles intercept clicks | `click` scrolls to the target, checks what is actually on top of it, presses the overlay's Accept/Close button or hides the layer, and says which. |
| Two things on the page share a name | `click` acts on the first and **says** it had a choice, with where the others are. Silence here is how a click meant for a wizard's submit button reopens a sidebar instead. |
| "Not found" and "not loaded yet" look the same | `wait` answers one of three things: there; still loading (requests in flight or the DOM changed in the last 800ms); absent on a page that has gone idle. |
| Secrets pass through the transcript | `fill_secret` takes a key NAME from a credentials file; the value reaches the page only. Snapshots and `inspect` show the field as `(secret)`, and screenshots paint over it. |
| Dropdowns are not `<select>` any more | `select` drives a real `<select>` and an ARIA listbox/combobox, and confirms from `aria-selected` rather than from the click having landed. |
| Filling a form costs a round-trip per field | `fill` takes a `fields` array and does the whole form in one call. |
| A flow costs a round-trip per action | `steps` runs a list of actions in one call (open, fill, select, next, wait, read...), each taking its own tool's arguments. It stops at the first step that fails and names it, so a half-done flow is never reported as done, and it ends on a snapshot of the page it left. |
| A screenshot you cannot see | `screenshot` returns the image itself, so looking at a page is one call rather than save-then-read. |
| You cannot tell what a page really did | `console` gives its errors, warnings and uncaught exceptions. `network` gives its requests, with `failed`, `thirdParty` and `match` filters. Both scoped to the current page. |
| You need why an element won't click, or how the page performs | `inspect` gives one element's box, the computed styles that decide if it's visible/clickable, its attributes, and whether something covers it (why a click may miss). `metrics` gives the page's timing and Core Web Vitals — TTFB, FCP, LCP, CLS — plus its request count and bytes. |
| You need to replay or tweak a request and read the raw response | `request` sends an HTTP call (method, url, headers, body) with the browser's live session and returns status, headers and body — the repeater. For endpoints you are authorised to test. |
| Auth expiry shows up as a redirect | Snapshots start with `auth: this looks like a login page` when the page is one. |
| A bot wall snapshots like an empty site | A challenge or block page is named — `blocked: this is an interstitial bot check (Cloudflare)` — instead of coming back as a page with nothing on it. It reports the wall; it does not get around one. |
| Wizards need "Next" found by hand every step | `next` presses the page's forward button, preferring one inside a form or dialog. |
| An iframe snapshots as nothing at all | Child frames are collected too and their refs prefixed — `[f1e3] button "Pay now"`. A card form, a consent dialog and an embedded editor are all iframes, so "the page looks empty" was a silent and common failure. A frame on another origin is named as unreadable rather than dropped. |
| A modal in an iframe arrives after the click returns | A frame that is still loading is waited for, then **named** if it still has not arrived — because a page settles the instant its main document goes quiet, and adding an overlay div is all the main document does. Without this, `click("Apply Now")` answered `overlay: "" covers 99% of the screen` and nothing else, nine seconds before the form inside it existed. A frame that was never given a `src` is not waited for, so an ad slot costs nothing. |
| A target inside a frame needs its ref looked up by hand | `'button "I AGREE"'` searches the page and then each child frame, and the reply says which frame matched, so you can address its siblings as `f1e3`. A page-level role query does not pierce an iframe, which made every step of an embedded form a snapshot-and-parse exercise. |
| `read` says a page has no text when the text is in a frame | When the main document is thin, `read` reads the child frames and labels them. An embedded application's main document is a wrapper, so the old answer — "no readable text on this page, try snapshot" — was wrong in the direction that tells you to stop looking. |
| A link opens a tab and there is no way back | `tabs` lists them (marking the one being driven), switches by index or URL substring, and closes one of its own. Attached to someone's browser, it never closes a tab they opened. |
| The page as prose, not as controls | `read` strips the navigation and furniture and returns the writing, in slices for a long page. `find` returns a window **centred on** your phrase rather than whichever slice it started in. The snapshot says what you can do; this says what it says. |
| A download goes nowhere | The browser discards downloads unless something asks for them, so "Export CSV" appeared to do nothing. They save to disk and `downloads` lists them with their paths, and `waitSeconds` waits for one to land, because a download arrives after the click returns. |
| A bot wall is blocking a page you are allowed to see | `solve` reopens it in a **visible window** so you clear the challenge yourself, then carries on. The profile is persistent, so later runs go straight through headless. It asks the human who is already sitting there; it does not spoof anything. |
| You are signed in, but the tool is not | `TB_CDP=auto` finds the browser you already have open and signed in (9222, 9224, 9333) and drives that session; `TB_CDP=9224` names a port outright. Closing detaches instead of shutting their browser. |
| An attach fails and nothing says so | A failed attach, and the fallback to a signed-out profile, come back **in the reply** rather than only on the server's stderr. A port number that has gone stale otherwise produces a browser that is logged out of everything while every answer still looks normal — and sign-in pages refusing it read as "this site blocks automation". `TB_CDP_STRICT=1` fails instead of falling back. |
| Firefox can reach none of your logins | `TB_FIREFOX_PROFILE=default` copies the session out of a real Firefox profile and starts Firefox on the copy, because Firefox cannot be attached to at all. Cookies, saved logins and permissions come across; a session kept only in `localStorage` does not. |

Also: `fill`, `upload` (file inputs, or an Upload button that opens a chooser), `press`, `back`,
`type` (real per-key keystrokes, for a field that ignores a set value), `cdp` (raw DevTools, for
anything the curated tools do not cover — Chromium only), `js` (the escape hatch), `close`. Dialogs never block a page silently: alerts are acknowledged, a
confirm is dismissed unless the click passed `confirm: true`, and the reply quotes what either said.

## Why `network` earns its place

A tracking script injected after hydration leaves **nothing** in the served HTML. We shipped a
privacy policy saying "no third-party tracking pixels" onto a site that was firing one on every
page load, and `curl` plus a source grep agreed with the policy both times. The network log is what
settled it, and it is what settled that the fix had worked.

Source tells you what a page might do. The network log tells you what it did.

## How it compares, including where it loses

Against **vercel-labs/agent-browser** (the closest tool, 43k stars) it is about **25x smaller** across five live pages (22.5x and 27.7x on the two runs of 2026-10-04, against its 0.38.2) and completes **10/10** of the same agent tasks to its 9/10, so the compaction costs no ability to act. It is not faster: those five pages took 8.6 s to its 6.3 s. The task benchmark is `bench/tasks.mjs` (a dropped element scores as a miss on either tool, so it is honest).

Against Playwright's MCP server — the default an agent is handed — it is **43.5x smaller** across
five live pages. That number is large because Playwright's format is verbose, not because this is
magic, so here is the closer comparison too.

**browser-use** already builds a compact representation and is far more widely adopted. Measured
the same day, its own `llm_representation()` on the same five pages totals **38,101 characters
against 11,475** — so about **3.3x**, and it **beats this tool on example.com** (138 vs 208), where
a page with almost nothing on it still costs us a header and a URL. `bench/browser-use.py`
reproduces that.

**Stagehand is not measured.** v4 depends on `@browserbasehq/sdk` and expects a paid Browserbase
account. An unmeasured competitor is left unmeasured rather than estimated.

## What a task costs, not just a page

After an action on the same page, only what changed comes back — `changed: +2 -2, 17 unchanged` and
the lines themselves — because clicking "Next" in a wizard moves a handful of lines and repeats
sixty. The full page is still sent when that is the honest answer: on a new URL, with nothing to
compare against, or when more than half the page moved.

Measured with `node bench/session.mjs`: **1.7x cheaper across the actions** of a click-heavy task.
On a form-filling task it saves **nothing at all**, because `fill` and `select` already answer in
twenty characters and never had the problem. Both numbers are in the benchmark.

## Notes

- One persistent profile at `~/.cache/thinbrowser/profile`, so a login made once survives.
  `TB_EPHEMERAL=1` uses a throwaway context; `TB_HEADED=1` shows the window.
- `TB_PROFILE` and `TB_CREDS` move the profile and the credentials file.
- Replies name elements by their label, never by a field's value — a value can be a secret.
- **`TB_CDP=auto` attaches to whichever browser is listening** (it tries 9222, 9224, 9333 and
  checks each is really a browser before connecting). Prefer it to a port number, because a port
  number goes stale: this tool shipped for weeks configured for 9222 while Chrome was on 9224, so
  every attach failed, every session quietly used a signed-out profile, and the sign-in pages that
  then refused it were read as "Google blocks automation". A number nobody has to keep in sync
  cannot go stale. `TB_CDP=9224` (a port or a full URL) still names one outright.
  Attaching exists because logging in is not something to automate: 2FA makes it impossible and
  doing it on someone's behalf is not the job. It opens its own page, never navigates theirs, and
  `close` detaches rather than shutting their browser. `cli/attach.mjs` does the same for one-off
  scripts outside the MCP (it reads `TB_CDP_PORT` first, then `TB_CDP`).
- **When an attach fails, the reply says so** — not just the server's stderr. A fallback to the
  tool's own signed-out profile used to be announced only on a channel no agent reads, so a session
  that could reach nothing behind a login looked exactly like one that could. `TB_CDP_STRICT=1`
  fails outright instead, for work that is pointless signed out.
- **`TB_FIREFOX_PROFILE=default` gives Firefox your logins.** Firefox cannot be attached to —
  `connectOverCDP` speaks the DevTools protocol and Playwright's Firefox does not — so the route in
  is the profile rather than the process: this copies the session out of a real Firefox profile
  (`default`, a name from `profiles.ini`, or a path) and starts Firefox on the copy. A copy because
  Firefox holds an exclusive lock on a live profile, and because this tool's writes have no business
  in the browser you use. Cookies, saved logins and site permissions come across; **a session kept
  only in `localStorage` does not**, so a site that works that way still looks signed out. Sign in
  again in Firefox and the copy refreshes itself on the next launch.
- `TB_DOWNLOADS` moves where downloads land (default `~/.cache/thinbrowser/downloads`).
- **WebKit on a distro that is not Ubuntu 24.04:** `npx playwright install-deps webkit` fails on
  Kali and Debian testing, because it apt-gets Ubuntu package names that do not exist there
  (`libicu74`, `libjpeg-turbo8`). `node cli/webkit-deps.mjs` fetches just the shared objects WebKit
  actually links and puts them in the bundle's own lib directory — no sudo, nothing outside
  `~/.cache`, and your system ICU untouched. Symlinking a newer ICU does not work: its symbols carry
  the major version, so the library loads and every symbol is missing.
- `TB_CHANNEL=chrome` uses the installed Google Chrome instead of the Chromium build Playwright
  ships — closer to what a visitor really runs. It does not get you past strict bot protection;
  measured, it makes no difference there.
- `npm test` runs the fixtures in `test/`: compactness, stable refs, forms, secrets, overlays, the
  three wait states, ambiguous targets, ARIA dropdowns, console, network, and the MCP protocol.
- `npm run test:local` runs that same suite where `node --test` refuses to start. Some Node builds
  ship without the internal glob module `--test` uses to expand `test/*.test.mjs` (Kali's `nodejs`
  is one), so it throws `Missing internal module 'internal/deps/brace-expansion'` before a single
  test runs — even on a literal filename. `test:local` lists the files itself and runs each in its
  own process, the isolation `--test` would have given. CI stays on `npm test`.

## Limits, so they are not a surprise

- All three engines run the whole suite in CI: Chromium, Firefox and WebKit. `TB_BROWSER` picks
  one, and each keeps its own profile directory.
- **Attaching (`TB_CDP`) is Chromium-only**, because it speaks the DevTools protocol and Playwright's
  Firefox and WebKit builds do not. Firefox reaches your logins a different way —
  `TB_FIREFOX_PROFILE` copies the session out of a real profile — and the two are not equivalent:
  attaching drives the live browser, so it is current and it has your extensions; a profile copy is
  a point in time, carries cookies and saved logins but not `localStorage`, and has no extensions at
  all. WebKit has neither. If what you need is an installed extension (a wallet, a password
  manager), it has to be a Chromium you started with `--remote-debugging-port`.
- The first eight child frames are collected, in document order; an ad-heavy page with dozens is capped.
- A child frame that is still loading is **waited for** (up to 6s) and then **named** rather than
  dropped, so a modal that lives in an iframe is no longer reported as a page with an overlay and
  nothing on it. A frame that was never given a `src` — the ad-slot pattern, written into by script
  — is not waited for, or every click on an ad-heavy page would pay that budget. A description such
  as `button "I AGREE"` searches the page first and then each child frame, and the reply says which
  frame it matched in, because elements there are addressed as `f1e3`.
- `snapshot` describes interactive elements and headings. For the prose, use `read`.
- `network` starts recording when the server starts driving, so it has nothing from before that.
  `thirdParty` tells sites apart without a public-suffix list: it knows country domains like
  `example.co.uk`, but two sites on one shared host such as `github.io` count as the same site.
- One server drives one tab at a time. Agents that share a server (subagents of one session) share
  that tab, so give each its own server if they browse at the same moment.
- **Two servers on one machine do not fight over the profile any more.** Firefox refuses to open a
  profile that is already open (Chromium tolerates it), so a second session used to die with
  "Firefox is already running, but is not responding" — about a browser the caller never started.
  A locked profile now falls back to a numbered one and says so in the reply, because that profile
  does not carry the logins the shared one does. Up to eight concurrent sessions; past that it
  reports the lock rather than inventing more profiles.
- Every call answers within `TB_CALL_TIMEOUT` seconds (default 120), plus any wait it was asked for
  (`solve`, `wait`, `downloads`). The browser work itself is not cancelled.

## What it will not do

It does not try to defeat bot protection, and it will not be made to. A Cloudflare interstitial, a
block page or a rate-limit notice is **reported** so you know what you are looking at.

There are two honest ways through, and which one you need depends on how hard the site is refusing.

`solve` reopens the page in a visible window and waits while **you** clear the challenge. A CAPTCHA
asks whether a human is present; if one is, they can answer it themselves, and the persistent
profile keeps the cookie so later runs go straight through. This handles ordinary CAPTCHAs.

**It does not handle Cloudflare's strict mode**, and that is worth knowing before you spend three
minutes on it. Some sites — claude.ai among them, measured — reject a Playwright-driven browser on
sight and loop the challenge forever, headed or not, with Playwright's Chromium or the real Google
Chrome binary. No amount of clicking clears it, because the question is not being asked of you.

For those, the answer is a browser **this tool did not launch**: start Chrome yourself with
`--remote-debugging-port=9224`, then run with `TB_CDP=9224`. The site has already cleared that
session, so there is nothing to solve. `solve` says so rather than letting you keep clicking.

What it will not do is *pretend*: spoofing a fingerprint is a race lost on the next update, it
breaks the terms of most sites worth visiting, and it is the fastest way to get a tool delisted.

## What it does with your data

It has no server, no account and no telemetry. Nothing is sent anywhere except to the websites you
point it at. Specifically:

- **Pages you visit.** Read into memory to build the snapshot, and handed back to whichever MCP
  client asked. Whatever is on the page — including personal data — reaches your model the same way
  anything else you paste does. Nothing about the page is kept by this tool beyond the browser
  profile below.
- **The browser profile** at `~/.cache/thinbrowser/profile` (one per engine). Cookies, local
  storage and logins, exactly as any browser keeps them, on your machine. `TB_EPHEMERAL=1` throws it
  away each run; deleting the directory signs everything out.
- **Credentials.** `fill_secret` reads a named value from your credentials file
  (`~/.config/rebel-studios/creds.env` by default, `TB_CREDS` to move it) and types it into the
  page. **The value never appears in the tool's reply**: snapshots and `inspect` show the field as
  `(secret)`, screenshots paint over it, and the file itself cannot be opened, uploaded or
  overwritten through the other tools. There are tests that fail if any of that leaks. The one
  exception is `js`, which returns whatever you ask the page for. The file is read, never written,
  and its values go nowhere but the field you named.
- **Downloads** land in `~/.cache/thinbrowser/downloads` (`TB_DOWNLOADS` to move it) and stay
  there until you remove them.
- **Screenshots** are returned inline to your client, and written to disk only when you pass a path.

Nothing is transmitted to Rebel Studios. There is no analytics, no crash reporting and no update
check. The only network traffic is the browser loading what you asked for — and `network` will show
you exactly what that was.

## Licence and responsibility

MIT. See [LICENSE](LICENSE).

It depends on Playwright, the Model Context Protocol SDK and Zod, each licensed separately by its
own authors, and Playwright downloads browser builds from Microsoft under their terms. None of that
is affected by this licence.

It drives a real browser and acts on real websites on your behalf, so you are responsible for what
you point it at: the terms of the sites you visit, the accounts you sign into, and the credentials
you make available to it.
