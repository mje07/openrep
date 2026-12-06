// Engine QA: checks every learner move (lines, quizzes, studies) with Stockfish.
//
//   npm run qa              analyse everything (uses/extends content/qa-cache.json)
//   npm run qa -- --check   no engine: fail if anything is unanalysed or flagged (used in CI)
//   npm run qa -- italian   only one course
//
// A learner move is flagged when it is more than LOSS_CP worse than the engine's best move
// and the position still matters (the move doesn't leave us clearly winning).
// Opponent moves that lose a lot but aren't tagged [%mistake] (or "?") are reported as hints,
// and tagged mistakes that don't actually lose anything are reported too.
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { Uci } from './uci.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const GEN = path.join(ROOT, 'src', 'lib', 'generated');
const CACHE_FILE = path.join(ROOT, 'content', 'qa-cache.json');
const DEPTH = 18;
const LOSS_CP = 60;
const QUIZ_LOSS_CP = 30;
const STILL_WINNING = 250;
const OPP_HINT_CP = 150;
const MISTAKE_MIN_CP = 80;
const THEORY_CP = 150;

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const only = args.filter((a) => !a.startsWith('--'));

const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');
const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) : {};
const key = (fen, uci) => `${epd(fen)}|${uci}|d${DEPTH}`;

let engine;
let fresh = 0;
const started = Date.now();
async function evalMove(fen, uci) {
	const k = key(fen, uci);
	if (cache[k]) return cache[k];
	if (checkOnly) return null;
	engine ??= new Uci();
	const [best] = await engine.analyse(fen, { depth: DEPTH });
	const mine = best.pv[0] === uci ? best : (await engine.analyse(fen, { depth: DEPTH, searchmoves: [uci] }))[0];
	const r = { best: best.cp, move: mine.cp, bestUci: best.pv[0] };
	cache[k] = r;
	if (++fresh % 25 === 0) {
		fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
		process.stdout.write(`  … ${fresh} positions analysed (${Math.round((Date.now() - started) / 1000)}s)\n`);
	}
	return r;
}

const san = (fen, uci) => {
	try {
		return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
	} catch {
		return uci;
	}
};

const index = JSON.parse(fs.readFileSync(path.join(GEN, 'index.json'), 'utf8'));
const flags = [];
const hints = [];
let missing = 0;
let checked = 0;

for (const summary of index) {
	if (only.length && !only.includes(summary.slug)) continue;
	const course = JSON.parse(fs.readFileSync(path.join(GEN, 'courses', `${summary.slug}.json`), 'utf8'));
	const items = [];
	for (const ch of course.chapters) {
		for (const v of ch.variations) items.push({ where: `${course.slug}/${v.id}`, startFen: v.startFen, moves: v.moves, limit: LOSS_CP, side: ch.side ?? course.side });
		for (const [i, seg] of (ch.study?.segments ?? []).entries())
			if (seg.kind !== 'model') // historical games are narrated as played, not recommended
				items.push({ where: `${course.slug}/study:${ch.id}#${i + 1}`, startFen: seg.startFen, moves: seg.moves, limit: LOSS_CP, study: true, side: ch.side ?? course.side });
	}
	for (const q of course.chapters.flatMap((c) => c.quizzes ?? [])) {
		if (q.type === 'choice') continue;
		items.push({ where: `${course.slug}/quiz:${q.id}`, startFen: q.fen, moves: q.solution, limit: QUIZ_LOSS_CP, quiz: true });
	}
	const seen = new Set();
	for (const it of items) {
		let fen = it.startFen;
		// studies narrate both sides (model games): the learner is whoever the study says, default course side
		for (const m of it.moves) {
			const before = fen;
			fen = m.fen;
			const k = `${epd(before)}|${m.uci}`;
			if (seen.has(k)) continue;
			seen.add(k);
			const learner = it.quiz ? m.color === it.moves[0].color : m.color === it.side;
			if (it.study && !learner && !m.mistake) continue; // model-game opponents may play anything
			const r = await evalMove(before, m.uci);
			if (!r) {
				missing++;
				continue;
			}
			const loss = r.best - r.move;
			if (learner && !m.mistake) {
				checked++;
				if (loss > (m.theory ? THEORY_CP : it.limit) && r.move < STILL_WINNING)
					flags.push(`${it.where}: ${m.san} loses ${loss} cp (eval ${r.move}); engine prefers ${san(before, r.bestUci)} (${r.best})`);
			} else if (m.mistake) {
				if (loss < MISTAKE_MIN_CP) hints.push(`${it.where}: ${m.san} is tagged as a mistake but only loses ${loss} cp`);
			} else if (loss > OPP_HINT_CP && r.best > -STILL_WINNING) {
				hints.push(`${it.where}: opponent ${m.san} loses ${loss} cp; tag it "?" if intended (engine prefers ${san(before, r.bestUci)})`);
			}
		}
	}
}

engine?.quit();
if (!checkOnly) fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
for (const h of hints) console.log(`  ~ ${h}`);
for (const f of flags) console.log(`  ✗ ${f}`);
console.log(
	`Engine QA: ${checked} learner moves checked at depth ${DEPTH}, ${flags.length} flagged, ${hints.length} hints` +
		(missing ? `, ${missing} positions not yet analysed (run npm run qa)` : '') +
		` (${Math.round((Date.now() - started) / 1000)}s).`
);
process.exit(flags.length || missing ? 1 : 0);
