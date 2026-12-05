// Screenshot + smoke test of the built site. Usage: node tests/screens.mjs <baseUrl> <outDir>
import { chromium } from 'playwright';
import fs from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4173';
const out = process.argv[3] ?? 'screens';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const sizes = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } };
const pages = (process.env.PAGES ?? '/,/courses,/courses/italian,/courses/italian/pianissimo-main/learn').split(',');
const errors = [];
for (const theme of (process.env.THEMES ?? 'light').split(',')) {
	for (const [name, vp] of Object.entries(sizes)) {
		if (process.env.SIZES && !process.env.SIZES.split(',').includes(name)) continue;
		const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: theme });
		const page = await ctx.newPage();
		page.on('pageerror', (e) => errors.push(`${name} ${page.url()}: ${e.message}`));
		page.on('console', (m) => m.type() === 'error' && errors.push(`${name} console: ${m.text()}`));
		for (const p of pages) {
			await page.goto(base + p, { waitUntil: 'networkidle' });
			await page.waitForTimeout(1600);
			const file = `${out}/${theme}-${name}-${p.replace(/\//g, '_') || 'home'}.png`;
			await page.screenshot({ path: file, fullPage: process.env.FULL === '1' });
			console.log('saved', file);
		}
		await ctx.close();
	}
}
await browser.close();
if (errors.length) console.log('ERRORS:\n' + errors.join('\n'));
