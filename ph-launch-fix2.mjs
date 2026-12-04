import { chromium } from 'playwright';
const DESC = `Phuzzles turns a photo into a puzzle you send. They can't see the picture until they put it back together, and the note you wrote stays locked until the last piece goes in.

They solve it in any browser — nothing to install on their end. Free on iPhone and Android; $2.99/mo removes ads and the daily feed limit.

People mostly use it for news they want someone to work for: a scan, a new puppy, a ring, a plane ticket.

It is not a printed keepsake, and you do need the app to make one.`;
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = await b.contexts()[0].newPage();
await p.goto('https://www.producthunt.com/posts/phuzzles/edit', { waitUntil:'domcontentloaded', timeout:60000 });
await p.waitForTimeout(5000);
await p.bringToFront();

const set = async (sel, val) => {
  const l = p.locator(sel).first();
  await l.scrollIntoViewIfNeeded();
  await p.waitForTimeout(200);
  await l.click({ force: true });
  await p.keyboard.press('ControlOrMeta+A');
  await p.keyboard.press('Delete');
  await l.type(val, { delay: 2 });
  await p.waitForTimeout(250);
  return p.$eval(sel, e => e.value.slice(0,70));
};
console.log('name   ->', await set('[name="name"]', 'Phuzzles'));
console.log('tagline->', await set('[name="tagline"]', 'Send a photo that arrives scrambled, with a hidden note'));
console.log('desc   ->', await set('[name="description"]', DESC));

const save = p.locator('button:has-text("Save changes")').first();
await save.scrollIntoViewIfNeeded();
await save.click({ force: true });
await p.waitForTimeout(5000);
const after = await p.evaluate(() => ({
  name: document.querySelector('[name="name"]')?.value,
  tagline: document.querySelector('[name="tagline"]')?.value,
  androidStill: /Made for Android/i.test(document.querySelector('[name="description"]')?.value || ''),
  notes: [...document.querySelectorAll('div,span')].filter(n=>n.children.length===0 && /Updated|Saved|No changes|error|Error|required/i.test(n.textContent)).map(n=>n.textContent.trim()).slice(0,4),
}));
console.log('after:', JSON.stringify(after));
await p.close(); await b.close();
