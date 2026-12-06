// End-to-end flow test against a running preview server.
// Usage: node tests/e2e.mjs http://localhost:4173 [course] [variation]
import { chromium } from 'playwright';
import fs from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4173';
const slug = process.argv[3] ?? 'italian';
const varId = process.argv[4] ?? 'pianissimo-main';
const course = JSON.parse(fs.readFileSync(`src/lib/generated/courses/${slug}.json`, 'utf8'));
const variation = course.chapters.flatMap((c) => c.variations).find((v) => v.id === varId);
const side = (course.chapters.find((c) => c.variations.some((v) => v.id === varId))?.side) ?? course.side;

const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 860) } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

let failures = 0;
const check = (cond, msg) => {
	console.log(`${cond ? '✓' : '✗'} ${msg}`);
	if (!cond) failures++;
};

async function squareCenter(sq) {
	const box = await page.locator('.board-wrap cg-board').boundingBox();
	const s = box.width / 8;
	let f = sq.charCodeAt(0) - 97;
	let r = Number(sq[1]) - 1;
	if (side === 'black') {
		f = 7 - f;
		r = 7 - r;
	}
	return { x: box.x + (f + 0.5) * s, y: box.y + (7 - r + 0.5) * s };
}
async function playUci(uci) {
	const a = await squareCenter(uci.slice(0, 2));
	const b = await squareCenter(uci.slice(2, 4));
	await page.mouse.click(a.x, a.y);
	await page.waitForTimeout(60);
	await page.mouse.click(b.x, b.y);
}
async function waitUserTurn(i) {
	// wait until the move list shows i moves played (opponent auto-move done)
	try {
		await page.waitForFunction((n) => document.querySelectorAll('.moves .san:not(.future):not(.ghost)').length >= n, i, { timeout: 5000 });
	} catch (e) {
		await page.screenshot({ path: process.env.FAIL_SHOT ?? 'e2e-failure.png' });
		console.log('timeout waiting for ply', i, 'played:', await page.locator('.moves .san:not(.future):not(.ghost)').count());
		throw e;
	}
}

// ---- Learn ----
await page.goto(`${base}/courses/${slug}/${varId}/learn`, { waitUntil: 'networkidle' });
for (let i = 0; i < variation.moves.length; i++) {
	const m = variation.moves[i];
	if (m.color !== side) continue;
	await waitUserTurn(i);
	await page.waitForTimeout(150);
	await playUci(m.uci);
}
await page.waitForSelector('.done', { timeout: 8000 });
check((await page.locator('.done h3').innerText()).includes('Line learned'), 'Learn mode completes with "Line learned!"');

// ---- Drill with one deliberate mistake ----
await page.goto(`${base}/courses/${slug}/${varId}/drill`, { waitUntil: 'networkidle' });
let mistakeMade = false;
for (let i = 0; i < variation.moves.length; i++) {
	const m = variation.moves[i];
	if (m.color !== side) continue;
	await waitUserTurn(i);
	await page.waitForTimeout(150);
	if (!mistakeMade) {
		// a legal but wrong move: find one via chess.js-free heuristic: try a pawn push from a2/a7
		const wrong = side === 'white' ? 'a2a3' : 'a7a6';
		if (wrong !== m.uci) {
			await playUci(wrong);
			await page.waitForTimeout(250);
			const fb = await page.locator('.drill-status').innerText();
			check(/Not quite/i.test(fb), 'Wrong move shows "Not quite" feedback');
			check((await page.locator('cg-board square.hint-from').count()) === 1, 'Hint highlights the source square after one mistake');
			mistakeMade = true;
			await page.waitForTimeout(200);
		}
	}
	await playUci(m.uci);
}
await page.waitForSelector('.done', { timeout: 8000 });
const doneText = await page.locator('.done').innerText();
check(/1 mistake/.test(doneText), 'Drill result reports 1 mistake');
check(/Hard/.test(doneText), 'Drill with one mistake is graded "Hard"');

// ---- Persistence ----
const prog = await page.evaluate(() => JSON.parse(localStorage.getItem('openrep:progress')));
const lp = prog.lines[`${slug}/${varId}`];
check(!!lp?.card && lp.drills === 1, 'Progress saved with an FSRS card after the drill');
check(prog.xp > 0, `XP awarded (${prog.xp})`);
check(!!prog.achievements['first-line'] && !!prog.achievements['first-drill'], 'Achievements unlocked (first line, first drill)');

await page.goto(`${base}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
check((await page.locator('h1').first().innerText()).includes('Ready to train'), 'Home switches to the dashboard after progress');

// ---- Review picks up due lines ----
await page.evaluate((key) => {
	const p = JSON.parse(localStorage.getItem('openrep:progress'));
	p.lines[key].card.dueAt = new Date(Date.now() - 60000).toISOString();
	localStorage.setItem('openrep:progress', JSON.stringify(p));
}, `${slug}/${varId}`);
await page.goto(`${base}/review`, { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
const dueTxt = await page.locator('.mode').first().innerText();
check(/1 line ready/.test(dueTxt), 'Review page shows the due line');
await page.locator('.mode').first().click();
await page.waitForSelector('.board-wrap', { timeout: 5000 });
check((await page.locator('.chip.accent').innerText()).includes('Review 1 / 1'), 'Review session starts in drill mode');

check(errors.length === 0, `No page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
process.exit(failures ? 1 : 0);
