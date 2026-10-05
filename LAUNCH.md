# thinbrowser — launch copy

Verified numbers as of 2026-10-04, against vercel-labs/agent-browser 0.38.2. Re-run `node bench/tasks.mjs`
and `node bench/vercel.mjs` before reusing them; live pages change.

- **vs Vercel's agent-browser**: 22.5x smaller on the task run (11,695 vs 263,299 chars) and 27.7x on the
  size run (11,766 vs 325,680), so about 25x; Wikipedia 41x. Task coverage 10/10 vs 9/10 (it omits
  example.com's heading, checked by hand).
- **Not faster**: 8.6 s vs 6.3 s across the five pages (thinbrowser waits for dynamic content to settle).
  Never claim speed.
- **No CLI mode**: the npm bin is the MCP launcher only. Say "MCP server", not "MCP server or CLI".
- HN titles are capped at 80 characters.

---

## Show HN (NOT posted: on 2026-10-04 HN held the rebelstudios account at /showlim; no thinbrowser story on HN as of 2026-10-05)

**Title:** Show HN: thinbrowser – AI agent page snapshots, ~25x smaller than agent-browser

**URL:** https://github.com/pgalyen1987/thinbrowser

**Text** (HN renders plain text: blank lines between paragraphs, two-space indent for code, no markdown):

```
I build agent tooling, and the browser step kept eating the context window. A full accessibility-tree snapshot of one docs page can run past 100,000 characters, and an agent reads a handful of pages per task.

thinbrowser returns less: headings, form fields and interactive elements with stable refs like [e12], then a short run of the page's text. The rest is dropped.

Smaller is easy if you're willing to lose what the agent needed, so the repo has a task benchmark next to the size one. Same five live pages, same tasks on both tools: a thing to click has to appear with a usable ref, and a value to read has to be present. Today's run against Vercel's agent-browser 0.38.2:

thinbrowser: 10/10 tasks, 11,695 characters in total.

agent-browser: 9/10 tasks, 263,299 characters in total.

That run came out 22.5x smaller and the size-only run 27.7x, so about 25x, with Wikipedia at 41x. agent-browser's one miss is real: its snapshot leaves out example.com's heading.

What it doesn't do: it isn't faster. The same five pages took 8.6 s against agent-browser's 6.3 s, mostly because it waits for dynamic content to settle before it snapshots.

It also gives the agent the parts of DevTools it can use: console errors, network requests, inspect (an element's box, its computed styles, and what is covering it, which is usually the answer to "why won't my click land"), Web Vitals, and a repeater that replays an HTTP call with the live session.

MIT, Node 20+, runs as an MCP server:

  claude mcp add thinbrowser -- npx -y thinbrowser

Code and both benchmarks: https://github.com/pgalyen1987/thinbrowser

If you have a page where it drops something it shouldn't, post it and I'll run the benchmark on it.
```

---

## Product Hunt

**Name:** thinbrowser
**Tagline:** Browser snapshots for AI agents, ~25x smaller — without dropping what they need
**Topics:** Artificial Intelligence, Developer Tools, Open Source

**Description:**
Feeding an AI agent a full page snapshot wastes thousands of tokens. thinbrowser returns a compact
snapshot — headings, forms, and interactive elements with stable refs, plus a short run of text —
that's ~25x smaller than vercel-labs/agent-browser across five live pages, while completing 10/10 of
the same agent tasks (it 9/10). Free, MIT, runs as an MCP server. Beyond snapshots it gives the agent the browser's DevTools — console, network, element inspection, performance/Web Vitals, and an HTTP repeater — so it can debug a page, not just read it. The task benchmark is in the repo so you can check the smaller snapshot still works.

**First comment (maker's note):**
Hi PH — I made this because every agent I built spent most of its context budget re-reading pages.
The trap with "smaller snapshot" is dropping the button the agent needed to click, so I shipped a
task benchmark alongside the size one: same tasks on thinbrowser and agent-browser, scored for
whether the element is actually there with a ref. ~25x smaller, 10/10 vs 9/10 coverage, reproducible.
It's not faster, and the size win is just returning less — the benchmark is there to prove that's
safe. Install is one line: `claude mcp add thinbrowser -- npx -y thinbrowser`. Repo:
https://github.com/pgalyen1987/thinbrowser — feedback welcome, especially pages where it drops
something it shouldn't.
