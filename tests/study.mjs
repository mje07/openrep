// Plays a study with the voice off at high speed: answers every "your move" stop (one wrong try
// first), and checks the study completes and is saved.
// Usage: node tests/study.mjs http://localhost:4173 italian giuoco-piano-the-slow-squeeze [shotsDir]
import { chromium } from 'playwright';
import fs from 'node:fs';
import { Chess } from 'chess.js';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const slug = process.argv[3] ?? 'italian';
const course = JSON.parse(fs.readFileSync(`src/lib/generated/courses/${slug}.json`, 'utf8'));
const chapter = course.chapters.find((c) => c.id === process.argv[4]) ?? course.chapters.find((c) => c.study);
const shots = process.argv[5];

const pauses = chapter.study.segments.flatMap((s) => [
	...(s.intro?.pause ? [{ fen: s.startFen, next: s.moves[0] }] : []),
	...s.moves.flatMap((m, i) => (m.pause && s.moves[i + 1] ? [{ fen: m.fen, next: s.moves[i + 1] }] : []))
]);

const b = await chromium.launch({ channel: 'msedge' });
const page = await b.newPage({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 860) } });
const problems = [];
let step = 'load';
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
	if ((chapter.side ?? course.side) === 'black') {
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
	await page.waitForTimeout(200);
}

await page.goto(`${base}/`, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.setItem('openrep:settings', JSON.stringify({ voice: false, studyRate: 25 })));
await page.goto(`${base}/courses/${slug}/study/${chapter.id}`, { waitUntil: 'networkidle' });
try {
	if (shots) await page.screenshot({ path: `${shots}/study-start-${process.env.W ?? 1280}.png` });
	await page.getByRole('button', { name: /play/i }).first().click();
	for (const [i, p] of pauses.entries()) {
		step = `pause ${i + 1} (${p.next.san})`;
		await page.waitForSelector('.pause-q', { timeout: 20000 });
		if (shots && i === 0) await page.screenshot({ path: `${shots}/study-pause-${process.env.W ?? 1280}.png` });
		const wrong = new Chess(p.fen).moves({ verbose: true }).find((m) => m.san !== p.next.san);
		await play(wrong.from + wrong.to);
		check(/Not quite/.test(await page.locator('.fb').innerText()), `${step}: wrong move gets feedback`);
		await play(p.next.uci);
		await page.waitForFunction(() => !document.querySelector('.pause-q'), null, { timeout: 3000 });
		check(true, `${step}: correct move resumes playback`);
	}
	step = 'finish';
	await page.waitForSelector('.done-card', { timeout: 30000 });
	check(true, 'study plays to the end');
	const prog = await page.evaluate(() => JSON.parse(localStorage.getItem('openrep:progress')));
	check(!!prog.studies[`${slug}/${chapter.id}`], 'study completion saved');
	if (shots) await page.screenshot({ path: `${shots}/study-done-${process.env.W ?? 1280}.png` });
	step = 'scrub';
	await page.getByRole('button', { name: 'Previous step' }).click();
	check(!(await page.locator('.done-card').count()), 'stepping back leaves the finish card');
} catch (e) {
	problems.push(`[${step}] FAILED ${e.message.split('\n')[0]}`);
	await page.screenshot({ path: 'e2e-failure.png' });
}
if (problems.length) console.log(problems.join('\n'));
await b.close();
process.exit(failures || problems.length ? 1 : 0);
