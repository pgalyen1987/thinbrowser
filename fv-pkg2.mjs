import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
const names=["Plugin Fix","Custom Plugin","Full Build"];
const descs=[
 "One small change or bug fix in an existing WooCommerce or WordPress plugin. Reproduced on a staging copy first, then fixed. You get the source.",
 "A working custom plugin: one feature, with its own settings page. Tested against a real WooCommerce install, written so a WordPress update won't break it.",
 "A multi-feature plugin built to your spec, with an admin interface. Tested on a real install, source included, and documented so another developer can pick it up."
];
const nameLoc = page.locator('textarea[placeholder="Name your package"]');
const descLoc = page.locator('textarea[placeholder="Describe the details of your offering"]');
for(let i=0;i<3;i++){
  await nameLoc.nth(i).click(); await nameLoc.nth(i).fill(names[i]); await page.waitForTimeout(350);
  await descLoc.nth(i).click(); await descLoc.nth(i).fill(descs[i]); await page.waitForTimeout(350);
}
await page.waitForTimeout(1200);
const check = await page.evaluate(()=>({
  names:Array.from(document.querySelectorAll('textarea[placeholder="Name your package"]')).map(e=>e.value),
  descLens:Array.from(document.querySelectorAll('textarea[placeholder="Describe the details of your offering"]')).map(e=>e.value.length)
}));
console.log(JSON.stringify(check));
await page.screenshot({path:"/home/me/agent-browser/fv-pkg2.png"});
await b.close();
