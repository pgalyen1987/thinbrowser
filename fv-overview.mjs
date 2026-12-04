import { chromium } from "playwright";
const CDP="http://127.0.0.1:9335";
const b = await chromium.connectOverCDP(CDP,{timeout:60000});
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("manage_gigs")) || pages[0];
const log=(...a)=>console.log(...a);

async function clickExact(text, minW=0, maxW=1e9){
  const h = await page.evaluateHandle(({text,minW,maxW})=>{
    const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
    const els=Array.from(document.querySelectorAll('div,span,li,button')).filter(v)
      .filter(e=>(e.innerText||"").trim()===text);
    const pick=els.find(e=>{const w=e.getBoundingClientRect().width;return w>=minW&&w<=maxW;});
    const el=pick||els[els.length-1];
    if(el) el.scrollIntoView({block:"center"});
    return el||null;
  },{text,minW,maxW});
  const el=h.asElement(); if(!el) return false;
  await page.waitForTimeout(600); await el.click(); return true;
}

await page.goto("https://www.fiverr.com/users/rebel_studios_/manage_gigs/build-or-fix-a-custom-woocommerce-plugin/edit?wizard=0&tab=general",{waitUntil:"domcontentloaded",timeout:60000});
await page.waitForTimeout(9000);
let t=(await page.evaluate(()=>document.body.innerText||"")).replace(/\s+/g," ");
log("blocked:",/human touch|PXCR/i.test(t));
if(/human touch|PXCR/i.test(t)){ log("BOT WALL - stopping, needs press & hold"); await b.close(); process.exit(2); }

log("open subcategory:", await clickExact("WEBSITE DEVELOPMENT",200,400));
await page.waitForTimeout(2500);
log("pick Software Development:", await clickExact("SOFTWARE DEVELOPMENT"));
await page.waitForTimeout(5000);

log("open service type:", await clickExact("SELECT A SERVICE TYPE",200,400));
await page.waitForTimeout(2500);
log("pick Plugins Development:", await clickExact("PLUGINS DEVELOPMENT"));
await page.waitForTimeout(4000);

const php = await page.evaluate(()=>{
  for(const row of Array.from(document.querySelectorAll('label,div')).filter(e=>(e.innerText||"").trim()==="PHP")){
    const rb=row.querySelector('input[type=radio],input[type=checkbox]')||row.parentElement?.querySelector('input[type=radio],input[type=checkbox]');
    if(rb){ if(!rb.checked) rb.click(); return rb.checked; }
  } return "not found";
});
log("PHP:",php);
await page.waitForTimeout(1500);

log("open PLATFORM tab:", await clickExact("PLATFORM *") || await clickExact("PLATFORM"));
await page.waitForTimeout(2500);
for(const w of ["WooCommerce","WordPress"]){
  const r=await page.evaluate((w)=>{
    for(const row of Array.from(document.querySelectorAll('label,div')).filter(e=>(e.innerText||"").trim()===w)){
      const cb=row.querySelector('input[type=checkbox]')||row.parentElement?.querySelector('input[type=checkbox]');
      if(cb){ if(!cb.checked) cb.click(); return true; }
    } return false;
  },w);
  log("platform",w,r);
  await page.waitForTimeout(700);
}
const verify = await page.evaluate(()=>{
  const o={}; document.querySelectorAll('input[type=checkbox],input[type=radio]').forEach(cb=>{
    const l=(cb.closest('label')?.innerText||cb.parentElement?.innerText||"").trim().slice(0,18);
    if(/^(WooCommerce|WordPress|PHP)$/i.test(l)) o[l]=cb.checked; });
  return o;
});
log("VERIFIED:",JSON.stringify(verify));
await page.screenshot({path:"/home/me/agent-browser/fv-ov.png"});
await b.close();
