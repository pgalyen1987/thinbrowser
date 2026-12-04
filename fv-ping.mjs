import { chromium } from "playwright";
console.log("connecting...");
const b = await chromium.connectOverCDP("http://127.0.0.1:9335",{timeout:90000});
console.log("connected; contexts:", b.contexts().length);
let n=0; for(const c of b.contexts()) n+=c.pages().length;
console.log("pages:",n);
await b.close();
console.log("ok");
