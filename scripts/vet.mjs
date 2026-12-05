// Vet draft lines before writing commentary.
//   node scripts/vet.mjs white drafts.txt
// drafts.txt: one line per draft, "id: 1. e4 e5 2. Nf3 ..." (blank lines and # comments ignored).
// Prints every learner move that loses more than 60 cp, and opponent moves that blunder (> 150 cp),
// using the same cache as engine-qa so later QA runs are instant.
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { Uci } from './uci.mjs';

const [side, file] = process.argv.slice(2);
const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE_FILE = path.join(ROOT, 'content', 'qa-cache.json');
const DEPTH = 18;
const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) : {};
const epd = (f) => f.split(' ').slice(0, 4).join(' ');
const engine = new Uci();

async function evalMove(fen, uci) {
	const k = `${epd(fen)}|${uci}|d${DEPTH}`;
	if (cache[k]) return cache[k];
	const [best] = await engine.analyse(fen, { depth: DEPTH });
	const mine = best.pv[0] === uci ? best : (await engine.analyse(fen, { depth: DEPTH, searchmoves: [uci] }))[0];
	return (cache[k] = { best: best.cp, move: mine.cp, bestUci: best.pv[0] });
}
const san = (fen, uci) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;

let bad = 0;
for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
	const t = raw.trim();
	if (!t || t.startsWith('#')) continue;
	const [id, moves] = t.includes(':') ? [t.slice(0, t.indexOf(':')), t.slice(t.indexOf(':') + 1)] : ['?', t];
	const c = new Chess();
	const notes = [];
	for (const tok of moves.split(/\s+/).filter((x) => x && !/^\d+\.+$/.test(x)).map((x) => x.replace(/^\d+\.+/, ''))) {
		const before = c.fen();
		const mover = c.turn() === 'w' ? 'white' : 'black';
		let mv;
		try {
			mv = c.move(tok.replace(/[?!]+$/, ''));
		} catch {
			notes.push(`ILLEGAL ${tok}`);
			break;
		}
		const r = await evalMove(before, mv.from + mv.to + (mv.promotion ?? ''));
		const loss = r.best - r.move;
		const num = `${new Chess(before).moveNumber()}${mover === 'white' ? '.' : '...'}`;
		if (mover === side && loss > 60 && r.move < 250) notes.push(`✗ ${num}${mv.san} -${loss} (best ${san(before, r.bestUci)})`);
		if (mover !== side && loss > 150) notes.push(`~ ${num}${mv.san} blunders -${loss} (best ${san(before, r.bestUci)})`);
	}
	let evalWhite = 0;
	if (!c.isGameOver()) {
		const [top] = await engine.analyse(c.fen(), { depth: DEPTH });
		evalWhite = (c.turn() === 'w' ? top.cp : -top.cp) / 100;
	}
	if (notes.some((n) => n.startsWith('✗') || n.startsWith('ILLEGAL'))) bad++;
	console.log(`${id.padEnd(22)} end ${evalWhite >= 0 ? '+' : ''}${evalWhite.toFixed(2)}  ${notes.join('  ')}`);
}
fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
engine.quit();
process.exit(bad ? 1 : 0);
