// Interaction flows that the page crawler can't reach: finish cards, "Next line",
// Practice from a line end, Drill Shuffle sessions, Explorer tab, settings.
// Usage: node tests/flow.mjs http://localhost:4173 [course]
import { chromium } from 'playwright';
import fs from 'node:fs';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const slug = process.argv[3] ?? 'italian';
const course = JSON.parse(fs.readFileSync(`src/lib/generated/courses/${slug}.json`, 'utf8'));
const flat = course.chapters.flatMap((c) => c.variations);
const side = course.chapters[0].side ?? course.side;

const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 860) } });
const page = await ctx.newPage();
let step = 'start';
const problems = [];
page.on('pageerror', (e) => problems.push(`[${step}] PAGEERROR ${e.message}\n${e.stack ?? ''}`));
page.on('console', (m) => m.type() === 'error' && !(step.startsWith('url ') && /404/.test(m.text())) && problems.push(`[${step}] CONSOLE ${m.text()}`));

async function errorPage() {
	const t = await page.locator('body').innerText().catch(() => '');
	if (/internal error|something went wrong/i.test(t)) problems.push(`[${step}] ERROR PAGE at ${page.url()}: ${t.replace(/\s+/g, ' ').slice(0, 160)}`);
}
async function squareCenter(sq, orient = side) {
	const box = await page.locator('cg-board').first().boundingBox();
	const s = box.width / 8;
	let f = sq.charCodeAt(0) - 97;
	let r = Number(sq[1]) - 1;
	if (orient === 'black') {
		f = 7 - f;
		r = 7 - r;
	}
	return { x: box.x + (f + 0.5) * s, y: box.y + (7 - r + 0.5) * s };
}
async function playUci(uci, orient) {
	const a = await squareCenter(uci.slice(0, 2), orient);
	const b = await squareCenter(uci.slice(2, 4), orient);
	await page.mouse.click(a.x, a.y);
	await page.waitForTimeout(60);
	await page.mouse.click(b.x, b.y);
}
async function playLine(v) {
	for (let i = 0; i < v.moves.length; i++) {
		const m = v.moves[i];
		if (m.color !== side) continue;
		await page.waitForFunction((n) => document.querySelectorAll('.moves .san:not(.future):not(.ghost)').length >= n, i, { timeout: 6000 });
		await page.waitForTimeout(150);
		await playUci(m.uci);
	}
	await page.waitForSelector('.done', { timeout: 8000 });
}

try {
	// Learn line 1, then "Next line" (client-side nav to the same route with new params)
	step = 'learn 1';
	await page.goto(`${base}/courses/${slug}/${flat[0].id}/learn`, { waitUntil: 'networkidle' });
	await playLine(flat[0]);
	step = 'next line';
	await page.getByRole('button', { name: /next line/i }).first().click();
	await page.waitForURL(new RegExp(flat[1].id));
	await page.waitForTimeout(500);
	await errorPage();
	step = 'learn 2';
	await playLine(flat[1]);
	await errorPage();

	// Drill this line from the finish card
	step = 'drill link';
	await page.getByRole('link', { name: /drill this line/i }).first().click();
	await page.waitForTimeout(800);
	await errorPage();
	step = 'drill 2';
	await playLine(flat[1]);
	await errorPage();

	// Practice from the line end
	step = 'practice link';
	await page.locator('a.practice-link').first().click();
	await page.waitForTimeout(3000);
	await errorPage();

	// Explorer tab & mode switch on a lesson
	step = 'explorer';
	await page.goto(`${base}/courses/${slug}/${flat[2].id}/learn`, { waitUntil: 'networkidle' });
	const tab = page.getByRole('tab', { name: /explorer/i });
	if (await tab.count()) {
		await tab.first().click();
		await page.waitForTimeout(2500);
	}
	await errorPage();
	step = 'mode switch';
	await page.getByRole('tab', { name: 'Drill' }).click();
	await page.waitForTimeout(800);
	await errorPage();

	// Course page links (review / shuffle) now that lines are learned
	for (const name of [/drill shuffle/i, /review/i]) {
		step = `course page ${name}`;
		await page.goto(`${base}/courses/${slug}`, { waitUntil: 'networkidle' });
		const l = page.getByRole('link', { name }).first();
		if (await l.isVisible().catch(() => false)) {
			await l.click();
			await page.waitForTimeout(1200);
			await errorPage();
		}
	}

	// Review page: shuffle across everything
	step = 'review shuffle';
	await page.goto(`${base}/review`, { waitUntil: 'networkidle' });
	for (const b of await page.locator('.mode').all()) {
		await page.goto(`${base}/review`, { waitUntil: 'networkidle' });
		await page.waitForTimeout(200);
		const btns = page.locator('.mode');
		const i = (await btns.all()).length;
		if (!i) break;
	}
	const modes = await page.locator('.mode').count();
	for (let i = 0; i < modes; i++) {
		step = `review mode ${i}`;
		await page.goto(`${base}/review`, { waitUntil: 'networkidle' });
		await page.locator('.mode').nth(i).click().catch(() => {});
		await page.waitForTimeout(1200);
		await errorPage();
	}

	// Profile: toggle every setting control
	step = 'profile settings';
	await page.goto(`${base}/profile`, { waitUntil: 'networkidle' });
	for (const c of await page.locator('main button:not([class*=danger]), main select, main input[type=checkbox]').all()) {
		const tag = await c.evaluate((e) => e.tagName);
		const txt = (await c.innerText().catch(() => '')) || '';
		if (/reset|import|export/i.test(txt)) continue;
		if (tag === 'SELECT') {
			const opts = await c.locator('option').allTextContents();
			if (opts.length) await c.selectOption({ index: opts.length - 1 }).catch(() => {});
		} else await c.click({ timeout: 1000 }).catch(() => {});
	}
	await page.waitForTimeout(300);
	await errorPage();

	// Practice page standalone, switch side and change levels
	step = 'practice page';
	await page.goto(`${base}/practice`, { waitUntil: 'networkidle' });
	await page.waitForTimeout(1500);
	await playUci('e2e4', 'white');
	await page.waitForTimeout(3000);
	for (const b of await page.locator('main button').all()) {
		const txt = (await b.innerText().catch(() => '')).trim();
		if (!txt) continue;
		step = `practice button "${txt.slice(0, 20)}"`;
		await b.click({ timeout: 1000 }).catch(() => {});
		await page.waitForTimeout(600);
		await errorPage();
	}
	await page.waitForTimeout(2000);
	await errorPage();

	// Unknown URLs fall back to 404.html (SPA)
	for (const u of ['/nope', '/courses/nope', `/courses/${slug}/nope/learn`, '/courses/', `/courses/${slug}/`]) {
		step = `url ${u}`;
		await page.goto(`${base}${u}`, { waitUntil: 'networkidle' });
		await page.waitForTimeout(400);
		const t = await page.locator('body').innerText();
		if (/internal error/i.test(t)) problems.push(`[${step}] INTERNAL ERROR page: ${t.replace(/\s+/g, ' ').slice(0, 160)}`);
	}
} catch (e) {
	problems.push(`[${step}] FLOW FAILED: ${e.message.split('\n')[0]}`);
	await page.screenshot({ path: 'e2e-failure.png' });
}

console.log(problems.length ? problems.join('\n') : 'no problems');
await browser.close();
process.exit(problems.length ? 1 : 0);
