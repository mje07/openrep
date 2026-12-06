// Plays through a Drill Shuffle session line by line ("Next line" between different variations).
import { chromium } from 'playwright';
import fs from 'node:fs';
const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const slug = process.argv[3] ?? 'italian';
const rounds = Number(process.argv[4] ?? 5);
const course = JSON.parse(fs.readFileSync(`src/lib/generated/courses/${slug}.json`, 'utf8'));
const flat = course.chapters.flatMap((c) => c.variations);
let side = course.side;
const sideOf = (v) => course.chapters.find((c) => c.variations.includes(v))?.side ?? course.side;
const b = await chromium.launch({ channel: 'msedge' });
const page = await b.newPage({ viewport: { width: 1280, height: 860 } });
const problems = [];
let step = '';
page.on('pageerror', (e) => problems.push(`[${step}] PAGEERROR ${e.message}`));
page.on('console', (m) => m.type() === 'error' && problems.push(`[${step}] CONSOLE ${m.text().split('\n')[0]}`));
await page.goto(`${base}/`, { waitUntil: 'networkidle' });
await page.evaluate((ids) => {
	const lines = {};
	for (const id of ids) lines[id] = { learnedAt: Date.now() - 86400000 };
	localStorage.setItem('openrep:progress', JSON.stringify({ lines, xp: 50, days: {}, achievements: {} }));
}, flat.map((v) => `${slug}/${v.id}`));
await page.goto(`${base}/review?mode=shuffle&course=${slug}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
if (!(await page.locator('cg-board').count())) await page.getByRole('button', { name: /Drill Shuffle/ }).click();
async function sq(s) {
	const box = await page.locator('cg-board').first().boundingBox();
	const w = box.width / 8;
	let f = s.charCodeAt(0) - 97, r = +s[1] - 1;
	if (side === 'black') { f = 7 - f; r = 7 - r; }
	return { x: box.x + (f + 0.5) * w, y: box.y + (7 - r + 0.5) * w };
}
try {
	for (let n = 0; n < rounds; n++) {
		const title = (await page.locator('h2').first().innerText()).trim();
		step = `round ${n + 1}: ${title}`;
		const v = flat.find((x) => x.title === title);
		if (!v) throw new Error('unknown line ' + title);
		side = sideOf(v);
		for (let i = 0; i < v.moves.length; i++) {
			if (v.moves[i].color !== side) continue;
			await page.waitForFunction((k) => document.querySelectorAll('.moves .san:not(.future):not(.ghost)').length >= k, i, { timeout: 6000 });
			await page.waitForTimeout(150);
			const a = await sq(v.moves[i].uci.slice(0, 2));
			await page.mouse.click(a.x, a.y);
			await page.waitForTimeout(60);
			const c = await sq(v.moves[i].uci.slice(2, 4));
			await page.mouse.click(c.x, c.y);
		}
		await page.waitForSelector('.done', { timeout: 8000 });
		await page.locator('.done button.primary').first().click();
		await page.waitForTimeout(1200);
		const t = await page.locator('body').innerText();
		if (/internal error|something went wrong/i.test(t)) { problems.push(`[${step}] ERROR PAGE`); break; }
		if (/session complete/i.test(t)) { console.log('session complete after', n + 1); break; }
	}
} catch (e) { problems.push(`[${step}] FAILED ${e.message.split('\n')[0]}`); await page.screenshot({ path: 'e2e-failure.png' }); }
console.log(problems.length ? problems.join('\n') : 'no problems');
await b.close();
process.exit(problems.length ? 1 : 0);
