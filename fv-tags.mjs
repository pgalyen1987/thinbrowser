import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
// tick WooCommerce if it exists in the plugins list
const woo = await page.evaluate(()=>{
  const rows=Array.from(document.querySelectorAll('label,div')).filter(e=>/^woocommerce$/i.test((e.innerText||"").trim()));
  for(const r of rows){const cb=r.querySelector('input[type=checkbox]')||r.parentElement?.querySelector('input[type=checkbox]');
    if(cb){if(!cb.checked)cb.click(); return true;}}
  return false;
});
console.log("woocommerce plugin ticked:",woo);
await page.waitForTimeout(800);
// search tags
const tags=["woocommerce","wordpress plugin","php","plugin development","ecommerce"];
const inp = page.locator('input').filter({hasNot:page.locator('[type=checkbox]')});
// find the tag input: the one near "Positive keywords"
const handle = await page.evaluateHandle(()=>{
  const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const ins=Array.from(document.querySelectorAll('input[type=text],input:not([type])')).filter(v);
  return ins[ins.length-1]||null;
});
const el=handle.asElement();
if(!el){console.log("no tag input found");}
else{
  for(const t of tags){ await el.click(); await el.type(t,{delay:40}); await page.keyboard.press("Enter"); await page.waitForTimeout(700); }
}
await page.waitForTimeout(1200);
const txt=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
const i=txt.indexOf("Positive keywords");
console.log(txt.slice(i,i+320));
await page.screenshot({path:"/home/me/agent-browser/fv-tags.png"});
await b.close();
