import { chromium } from 'playwright';
const [url, sel, out, w = '1440', h = '900'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.DPR ?? 2) });
await p.goto(url, { waitUntil: 'networkidle' });
await p.waitForTimeout(800);
await p.locator(sel).first().screenshot({ path: out });
await b.close();
