import { chromium } from 'playwright';
import fs from 'fs';
const CRED = '/home/me/.config/rebel-studios/creds.env';
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const pages = b.contexts().flatMap(c => c.pages());
const p = pages.find(x => x.url().includes('codemagic.io/settings'));
if (!p) { console.log('NO codemagic settings tab. urls:\n' + pages.map(x => x.url()).join('\n')); await b.close(); process.exit(1); }
const tok = await p.evaluate(() => {
  const el = [...document.querySelectorAll('*')].find(e => e.children.length === 0 && /^[A-Za-z0-9_\-.]{30,}$/.test((e.textContent || '').trim()));
  return el ? el.textContent.trim() : null;
});
if (!tok) { console.log('token not visible on the page'); await b.close(); process.exit(1); }
let cur = fs.readFileSync(CRED, 'utf8');
if (/^CODEMAGIC_API_TOKEN=/m.test(cur)) cur = cur.replace(/^CODEMAGIC_API_TOKEN=.*$/m, 'CODEMAGIC_API_TOKEN=' + tok);
else cur = cur.replace(/\s*$/, '\n') + 'CODEMAGIC_API_TOKEN=' + tok + '\n';
fs.writeFileSync(CRED, cur, { mode: 0o600 });
console.log('STORED CODEMAGIC_API_TOKEN, length ' + tok.length);
await b.close();
