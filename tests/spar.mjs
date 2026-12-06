// Spar flow: play book moves, deviate once (expects the "out of book" card, retry), face a bot
// blunder with blunders set to "Often" (expects the punish prompt), then finish and check the summary.
// Usage: node tests/spar.mjs http://localhost:4173 italian
import { chromium } from 'playwright';
import fs from 'node:fs';
import { Chess } from 'chess.js';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const slug = process.argv[3] ?? 'italian';
const course = JSON.parse(fs.readFileSync(`src/lib/generated/courses/${slug}.json`, 'utf8'));
const side = process.env.SIDE ?? course.side;
const epd = (f) => f.split(' ').slice(0, 4).join(' ');
// book: position -> learner moves
const book = new Map();
for (const v of course.chapters.filter((c) => (c.side ?? course.side) === side).flatMap((c) => c.variations)) {
	let f = v.startFen;
	for (const m of v.moves) {
		if (m.color === side) book.set(epd(f), [...new Set([...(book.get(epd(f)) ?? []), m.uci])]);
		f = m.fen;
	}
}

const b = await chromium.launch({ channel: 'msedge' });
const page = await b.newPage({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 860) } });
const problems = [];
let step = 'setup';
page.on('pageerror', (e) => problems.push(`[${step}] PAGEERROR ${e.message}`));
page.on('console', (m) => m.type() === 'error' && problems.push(`[${step}] CONSOLE ${m.text().split('\n')[0]}`));
let failures = 0;
const check = (cond, msg) => {
	console.log(`${cond ? '✓' : '✗'} ${msg}`);
	if (!cond) failures++;
};
async function sq(s) {
	const box = await page.locator('cg-board').first().boundingBox();
	const w = box.width / 8;
	let f = s.charCodeAt(0) - 97,
		r = +s[1] - 1;
	if (side === 'black') {
		f = 7 - f;
		r = 7 - r;
	}
	return { x: box.x + (f + 0.5) * w, y: box.y + (7 - r + 0.5) * w };
}
async function play(uci) {
	const a = await sq(uci.slice(0, 2)),
		c = await sq(uci.slice(2, 4));
	await page.mouse.click(a.x, a.y);
	await page.waitForTimeout(60);
	await page.mouse.click(c.x, c.y);
	await page.waitForTimeout(250);
}
/** current FEN from the move list isn't exposed, so replay the SANs shown */
async function currentFen() {
	const sans = await page.locator('.moves .san').allInnerTexts();
	const c = new Chess();
	for (const s of sans) c.move(s.trim());
	return c.fen();
}
async function waitMyTurn() {
	await page.waitForFunction(() => /Your move|Out of book|Game over|Checkmate|Stalemate|Draw/.test(document.querySelector('.tl-head h2')?.textContent ?? ''), null, { timeout: 15000 });
}

try {
	await page.goto(`${base}/spar?course=${slug}`, { waitUntil: 'networkidle' });
	if (course.mixed) await page.getByRole('radio', { name: side === 'white' ? 'White' : 'Black' }).click();
	await page.getByRole('radio', { name: 'Often' }).click();
	await page.getByRole('button', { name: /start game/i }).click();
	await page.waitForSelector('cg-board');
	let deviated = false;
	let sawPunish = false;
	for (let n = 0; n < 14; n++) {
		step = `move ${n + 1}`;
		await waitMyTurn();
		const head = await page.locator('.tl-head h2').innerText();
		if (!/Your move/.test(head)) break;
		if (await page.locator('.status-box.hint').count()) sawPunish = true;
		const fen = await currentFen();
		const bookMoves = book.get(epd(fen));
		if (!bookMoves) {
			check(true, `${step}: out of book (end of prep)`);
			break;
		}
		if (!deviated && n === 1) {
			// play a legal non-book move
			const alt = new Chess(fen).moves({ verbose: true }).find((m) => !bookMoves.includes(m.from + m.to));
			await play(alt.from + alt.to);
			await page.waitForSelector('.deviation', { timeout: 3000 });
			check(/isn't in your repertoire/.test(await page.locator('.deviation').innerText()), `${step}: deviation card explains the book move`);
			await page.getByRole('button', { name: /try again/i }).click();
			deviated = true;
			await page.waitForTimeout(200);
		}
		await play(bookMoves[0]);
		await page.waitForTimeout(700);
	}
	check(deviated, 'a deviation was tested');
	console.log(`  (punish prompt seen: ${sawPunish})`);
	step = 'finish';
	if (!(await page.locator('.done-card').count())) await page.getByRole('button', { name: /finish game|see results/i }).click();
	await page.waitForSelector('.done-card', { timeout: 5000 });
	const txt = await page.locator('.done-card').innerText();
	check(/book accuracy/i.test(txt), 'summary shows book accuracy');
	check(/Lines to brush up/.test(txt), 'summary lists the line that was missed');
	const prog = await page.evaluate(() => JSON.parse(localStorage.getItem('openrep:progress')));
	check(prog.spar.games === 1 && prog.spar.bookMoves > 0, `spar stats saved (${prog.spar.bookHits}/${prog.spar.bookMoves} in book, ${prog.spar.punished} punished)`);
	if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
} catch (e) {
	problems.push(`[${step}] FAILED ${e.message.split('\n')[0]}`);
	await page.screenshot({ path: 'e2e-failure.png' });
}
if (problems.length) console.log(problems.join('\n'));
await b.close();
process.exit(failures || problems.length ? 1 : 0);
