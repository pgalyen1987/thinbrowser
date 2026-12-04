import { chromium } from 'playwright';
const b=await chromium.launch({headless:true,args:['--no-sandbox']});
const p=await (await b.newContext({viewport:{width:500,height:1000}})).newPage();
await p.goto('http://127.0.0.1:8912/404.html?p=461e9ghc2IiX1bPGSeW0',{waitUntil:'load',timeout:60000});
await p.waitForTimeout(6000);
// force the win state rather than solving 25 jigsaw pieces: the button is created in win()
const r = await p.evaluate(() => {
  const el = document.getElementById('more-puzzles');
  return { existsBeforeWin: !!el, bodyHas: /Solve another/i.test(document.body.innerText) };
});
console.log('before win:', JSON.stringify(r));
await b.close();
