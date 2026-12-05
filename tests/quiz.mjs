// Plays through a chapter's quizzes: each find-move/punish quiz gets one wrong move first
// (checks feedback + hint), then the solution; choice quizzes get a wrong option, then the right one.
// Usage: node tests/quiz.mjs http://localhost:4173 italian sidelines-and-traps [shotsDir]
import { chromium } from 'playwright';
import fs from 'node:fs';
import { Chess } from 'chess.js';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const slug = process.argv[3] ?? 'italian';
const chapterId = process.argv[4];
const shots = process.argv[5];
const course = JSON.parse(fs.readFileSync(`src/lib/generated/courses/${slug}.json`, 'utf8'));
const chapter = course.chapters.find((c) => c.id === chapterId) ?? course.chapters.find((c) => c.quizzes.length);

const b = await chromium.launch({ channel: 'msedge' });
const page = await b.newPage({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 860) } });
const problems = [];
let step = '';
page.on('pageerror', (e) => problems.push(`[${step}] PAGEERROR ${e.message}`));
page.on('console', (m) => m.type() === 'error' && problems.push(`[${step}] CONSOLE ${m.text().split('\n')[0]}`));
let failures = 0;
const check = (cond, msg) => {
	console.log(`${cond ? '✓' : '✗'} ${msg}`);
	if (!cond) failures++;
};

async function sq(s, orient) {
	const box = await page.locator('cg-board').first().boundingBox();
	const w = box.width / 8;
	let f = s.charCodeAt(0) - 97,
		r = +s[1] - 1;
	if (orient === 'black') {
		f = 7 - f;
		r = 7 - r;
	}
	return { x: box.x + (f + 0.5) * w, y: box.y + (7 - r + 0.5) * w };
}
async function play(uci, orient) {
	const a = await sq(uci.slice(0, 2), orient),
		c = await sq(uci.slice(2, 4), orient);
	await page.mouse.click(a.x, a.y);
	await page.waitForTimeout(60);
	await page.mouse.click(c.x, c.y);
	await page.waitForTimeout(250);
}
/** a legal move that is not in the accepted set, preferring a quiet pawn move */
function wrongMove(q) {
	const c = new Chess(q.fen);
	const ok = new Set([q.solution[0].san, ...q.accept]);
	const moves = c.moves({ verbose: true }).filter((m) => !ok.has(m.san));
	const pick = moves.find((m) => m.piece === 'p') ?? moves[0];
	return pick.from + pick.to;
}

await page.goto(`${base}/courses/${slug}/quiz/${chapter.id}`, { waitUntil: 'networkidle' });
try {
	for (const [i, q] of chapter.quizzes.entries()) {
		step = `quiz ${i + 1} ${q.id} (${q.type})`;
		await page.waitForSelector('.tl-panel h2');
		check((await page.locator('.tl-panel h2').innerText()).trim() === q.prompt, `${step}: shows the prompt`);
		if (q.type === 'choice') {
			const wrong = q.options.findIndex((o) => !o.correct);
			const right = q.options.findIndex((o) => o.correct);
			await page.locator('.option').nth(wrong).click();
			check((await page.locator('.option.wrong').count()) === 1, `${step}: wrong option marked`);
			await page.locator('.option').nth(right).click();
		} else {
			await play(wrongMove(q), q.orientation);
			check(/wrong/.test(await page.locator('.status-box').getAttribute('class')), `${step}: wrong move gives feedback`);
			check((await page.locator('cg-board square.hint-from').count()) === 1, `${step}: hint highlights the piece`);
			for (let k = 0; k < q.solution.length; k++) {
				const m = q.solution[k];
				if (m.color !== q.orientation) {
					await page.waitForTimeout(700); // opponent reply auto-plays
					continue;
				}
				await play(m.uci, q.orientation);
			}
		}
		await page.waitForSelector('.done-card', { timeout: 5000 });
		const txt = await page.locator('.done-card').innerText();
		check(txt.includes(q.explanation.slice(0, 30)), `${step}: explanation shown`);
		if (shots && i === 0) await page.screenshot({ path: `${shots}/quiz-done-${process.env.W ?? 1280}.png` });
		await page.locator('.done-card button.primary').click();
		await page.waitForTimeout(300);
	}
	step = 'summary';
	await page.waitForSelector('.summary', { timeout: 5000 });
	check(/Chapter quiz complete/.test(await page.locator('.summary').innerText()), 'chapter summary shown');
	const prog = await page.evaluate(() => JSON.parse(localStorage.getItem('openrep:progress')));
	const missing = chapter.quizzes.filter((q) => !prog.quizzes[`${slug}/${q.id}`]?.card).map((q) => q.id);
	check(!missing.length, `every quiz has an FSRS card${missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''}`);
} catch (e) {
	problems.push(`[${step}] FAILED ${e.message.split('\n')[0]}`);
	await page.screenshot({ path: 'e2e-failure.png' });
}
if (problems.length) console.log(problems.join('\n'));
await b.close();
process.exit(failures || problems.length ? 1 : 0);
