import { chromium } from 'playwright';
const DESC = `Phuzzles turns a photo into a puzzle you send. They can't see the picture until they put it back together, and the note you wrote stays locked until the last piece goes in.

They solve it in any browser — nothing to install on their end. Free on iPhone and Android; $2.99/mo removes ads and the daily feed limit.

People mostly use it for news they want someone to work for: a scan, a new puppy, a ring, a plane ticket.

It is not a printed keepsake, and you do need the app to make one.`;
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto('https://www.producthunt.com/posts/phuzzles/edit', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(3000);

const before = await p.evaluate(() => ({
  name: document.querySelector('[name="name"]').value,
  tagline: document.querySelector('[name="tagline"]').value,
  descHasAndroid: /Made for Android/i.test(document.querySelector('[name="description"]').value),
}));
console.log('before:', JSON.stringify(before));

await p.fill('[name="name"]', 'Phuzzles');
await p.fill('[name="tagline"]', 'Send a photo that arrives scrambled, with a hidden note');
await p.fill('[name="description"]', DESC);
await p.waitForTimeout(500);

const btns = await p.$$eval('button', ns => ns.map(n=>n.textContent.trim()).filter(t=>t&&t.length<30));
console.log('buttons:', JSON.stringify(btns.slice(0,15)));
const save = p.locator('button:has-text("Save")').first();
if (await save.count() === 0) { console.log('NO SAVE BUTTON — not saving'); }
else {
  await save.click();
  await p.waitForTimeout(4500);
  const toast = await p.$$eval('div,span', ns => ns.filter(n=>n.children.length===0 && /Updated|Saved|error|Error|required/i.test(n.textContent)).map(n=>n.textContent.trim()).slice(0,4));
  console.log('toast:', JSON.stringify(toast));
}
await p.close(); await b.close();
