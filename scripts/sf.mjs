// Authoring helper: ask Stockfish about a line.
//
//   node scripts/sf.mjs "1. e4 e5 2. Nf3 Nc6 3. Bc4"            top 3 moves at the end of the line
//   node scripts/sf.mjs "1. e4 e5 2. Nf3" --walk                eval + best move after every ply
//   node scripts/sf.mjs "1. e4 e5" --pv 12 --multipv 5 --depth 20
//   node scripts/sf.mjs --fen "<fen>"                           start from a FEN instead
import { Chess } from 'chess.js';
import { Uci } from './uci.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 ? args[i + 1] : dflt;
};
const depth = Number(opt('depth', 18));
const multipv = Number(opt('multipv', 3));
const pvLen = Number(opt('pv', 8));
const walk = args.includes('--walk');
const fen = opt('fen');
const line = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? '';

const chess = new Chess(fen);
const moves = line.split(/\s+/).filter((t) => t && !/^\d+\.+$/.test(t)).map((t) => t.replace(/^\d+\.+/, ''));

const fmt = (cp, whiteToMove) => {
	const w = whiteToMove ? cp : -cp;
	if (Math.abs(w) > 9000) return `${w > 0 ? '' : '-'}M${Math.round((10000 - Math.abs(w)) / 10)}`;
	return (w > 0 ? '+' : '') + (w / 100).toFixed(2);
};
const pvSan = (fen0, pv) => {
	const c = new Chess(fen0);
	const out = [];
	for (const u of pv.slice(0, pvLen)) {
		const num = c.turn() === 'w' ? `${c.moveNumber()}.` : out.length === 0 ? `${c.moveNumber()}...` : '';
		try {
			out.push(num + c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
		} catch {
			break;
		}
	}
	return out.join(' ');
};

const engine = new Uci();
if (walk) {
	for (const m of moves) {
		const before = chess.fen();
		const mv = chess.move(m);
		const uci = mv.from + mv.to + (mv.promotion ?? '');
		const [best] = await engine.analyse(before, { depth });
		const mine = best.pv[0] === uci ? best : (await engine.analyse(before, { depth, searchmoves: [uci] }))[0];
		const wtm = before.split(' ')[1] === 'w';
		const loss = best.cp - mine.cp;
		const label = `${wtm ? `${new Chess(before).moveNumber()}.` : `${new Chess(before).moveNumber()}...`}${mv.san}`;
		console.log(`${label.padEnd(12)} ${fmt(mine.cp, wtm).padStart(7)}${loss > 30 ? `   (best ${pvSan(before, best.pv).split(' ')[0]} ${fmt(best.cp, wtm)}, -${loss})` : ''}`);
	}
} else {
	for (const m of moves) chess.move(m);
}
const now = chess.fen();
console.log(`\nPosition: ${now}`);
const wtm = now.split(' ')[1] === 'w';
for (const l of await engine.analyse(now, { depth, multipv })) console.log(`  ${fmt(l.cp, wtm).padStart(7)}  ${pvSan(now, l.pv)}`);
engine.quit();
