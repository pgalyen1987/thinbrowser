import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9226");
const ctx = b.contexts()[0];
const blank = await ctx.newPage();
await blank.goto("about:blank").catch(()=>{});
for (const p of ctx.pages()) { if (p !== blank) await p.close().catch(()=>{}); }
console.log("tabs left:", ctx.pages().length, ctx.pages().map(p=>p.url()).join(","));
await b.close();
