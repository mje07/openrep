// Visits every prerendered page (full load) and follows in-app links client-side, reporting errors.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const prefix = new URL(base).pathname.replace(/\/$/, '');
const files = [];
(function walk(d) {
	for (const f of fs.readdirSync(d)) {
		const p = path.join(d, f);
		if (fs.statSync(p).isDirectory()) { if (f !== '_app' && f !== 'engine') walk(p); }
		else if (f.endsWith('.html') && f !== '404.html') files.push(path.relative('build', p).split(path.sep).join('/').replace(/(index)?\.html$/, ''));
	}
})('build');
const b = await chromium.launch({ channel: 'msedge' });
const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
const p = await ctx.newPage();
let cur = '';
const problems = [];
p.on('pageerror', (e) => problems.push(`${cur} PAGEERROR ${e.message}`));
p.on('console', (m) => m.type() === 'error' && problems.push(`${cur} CONSOLE ${m.text()}`));
async function check() {
	const t = await p.locator('body').innerText().catch(() => '');
	if (/internal error|something went wrong/i.test(t)) problems.push(`${cur} ERROR PAGE: ${t.slice(0, 200).replace(/\s+/g, ' ')}`);
}
for (const f of files) {
	cur = 'load /' + f;
	await p.goto(`${base}/${f}`, { waitUntil: 'networkidle' });
	await check();
}
// client-side: click every internal link from a few hub pages
for (const hub of ['', 'courses', 'courses/italian', 'review', 'profile', 'practice']) {
	await p.goto(`${base}/${hub}`, { waitUntil: 'networkidle' });
	const hrefs = [...new Set(await p.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href'))))].filter((h) => h.startsWith(prefix + '/') || h === prefix);
	for (const h of hrefs) {
		await p.goto(`${base}/${hub}`, { waitUntil: 'networkidle' });
		cur = `nav ${hub} -> ${h}`;
		const a = p.locator(`a[href="${h}"]`).first();
		if (!(await a.isVisible())) continue;
		await a.click();
		await p.waitForLoadState('networkidle');
		await p.waitForTimeout(300);
		await check();
	}
}
console.log(`${files.length} pages checked`);
console.log(problems.length ? problems.join('\n') : 'no problems');
await b.close();
