import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 980, height: 820 }, deviceScaleFactor: 2 });
await p.goto('file:///tmp/claude-1000/-home-me/8320ef49-3c24-4b11-a089-67586866f146/scratchpad/note-variants.html');
await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/claude-1000/-home-me/8320ef49-3c24-4b11-a089-67586866f146/scratchpad/note-variants.png', fullPage: true });
console.log('shot ok');
await b.close(); process.exit(0);
