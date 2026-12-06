// Mine the bad moves club players actually play.
//   node scripts/mine-maia.mjs                 all courses + the opening tree
//   node scripts/mine-maia.mjs italian opening only these
//
// For every position where the learner's opponent is to move (in each course), and for a small tree of
// common human openings from the start position, ask Maia (1100/1500/1900) which moves humans play.
// Moves with at least MIN_P probability are checked with Stockfish; those losing >= MIN_LOSS centipawns
// that the course doesn't already cover are written to content/mined/<name>.json and REPORT.md.
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { Uci } from './uci.mjs';
import { Maia, MAIA_ELOS } from './maia.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const GEN = path.join(ROOT, 'src', 'lib', 'generated');
const OUT = path.join(ROOT, 'content', 'mined');
const MAIA_CACHE = path.join(OUT, 'maia-cache.json');
const SF_CACHE = path.join(OUT, 'sf-cache.json');
const MIN_P = 0.05;
const MIN_LOSS = 100;
const DEPTH = 14;
const TREE_PLIES = 6;
const TREE_WIDTH = 3;

const only = process.argv.slice(2);
const want = (n) => !only.length || only.includes(n);
fs.mkdirSync(OUT, { recursive: true });
const epd = (f) => f.split(' ').slice(0, 4).join(' ');
const load = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {});
const maiaCache = load(MAIA_CACHE);
const sfCache = load(SF_CACHE);
const save = () => {
	fs.writeFileSync(MAIA_CACHE, JSON.stringify(maiaCache));
	fs.writeFileSync(SF_CACHE, JSON.stringify(sfCache));
};

const maias = {};
async function humanPolicy(fen) {
	const k = epd(fen);
	if (maiaCache[k]) return maiaCache[k];
	const out = {};
	for (const elo of MAIA_ELOS) {
		maias[elo] ??= new Maia(elo);
		out[elo] = await maias[elo].policy(fen);
	}
	return (maiaCache[k] = out);
}

let sf;
const sanLine = (fen, pv, n = 8) => {
	const c = new Chess(fen);
	const out = [];
	for (const u of pv.slice(0, n)) {
		try {
			out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
		} catch {
			break;
		}
	}
	return out;
};
/** { best, move, bestUci, refutation: uci[] } from the mover's point of view. */
async function judge(fen, uci) {
	const k = `${epd(fen)}|${uci}|d${DEPTH}`;
	if (sfCache[k]) return sfCache[k];
	sf ??= new Uci();
	const [best] = await sf.analyse(fen, { depth: DEPTH });
	const [mine] = best.pv[0] === uci ? [best] : await sf.analyse(fen, { depth: DEPTH, searchmoves: [uci] });
	return (sfCache[k] = { best: best.cp, move: mine.cp, bestUci: best.pv[0], refutation: mine.pv.slice(1, 9) });
}

/** Candidate human mistakes in one position. `known` = ucis already covered there. */
async function mistakesAt(fen, known) {
	const pol = await humanPolicy(fen);
	const moves = new Set(MAIA_ELOS.flatMap((e) => Object.entries(pol[e]).filter(([, p]) => p >= MIN_P).map(([u]) => u)));
	const found = [];
	for (const uci of moves) {
		if (known.has(uci)) continue;
		const r = await judge(fen, uci);
		const loss = r.best - r.move;
		if (loss < MIN_LOSS) continue;
		const after = new Chess(fen);
		const mv = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
		found.push({
			san: mv.san,
			uci,
			p: Object.fromEntries(MAIA_ELOS.map((e) => [e, Math.round((pol[e][uci] ?? 0) * 1000) / 1000])),
			loss,
			evalAfter: -r.move,
			refutation: sanLine(after.fen(), r.refutation),
			best: sanLine(fen, [r.bestUci])[0]
		});
	}
	return found;
}

const score = (m) => Math.max(...Object.values(m.p)) * Math.min(m.loss, 600);
const moveText = (path) => path.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}.${s}` : s)).join(' ');

const reports = [];

// ---------- courses ----------
const index = JSON.parse(fs.readFileSync(path.join(GEN, 'index.json'), 'utf8'));
for (const summary of index) {
	if (!want(summary.slug)) continue;
	const course = JSON.parse(fs.readFileSync(path.join(GEN, 'courses', `${summary.slug}.json`), 'utf8'));
	// position -> { fen, path, known ucis, line ids }
	const positions = new Map();
	for (const ch of course.chapters) {
		const learner = ch.side ?? course.side;
		for (const v of ch.variations) {
			let fen = v.startFen;
			const sans = [];
			for (const m of v.moves) {
				const turn = fen.split(' ')[1] === 'w' ? 'white' : 'black';
				if (turn !== learner) {
					const k = epd(fen);
					const e = positions.get(k) ?? { fen, path: [...sans], known: new Set(), lines: new Set(), learner };
					e.known.add(m.uci);
					e.lines.add(v.id);
					positions.set(k, e);
				}
				sans.push(m.san);
				fen = m.fen;
			}
		}
	}
	const results = [];
	let n = 0;
	for (const e of positions.values()) {
		for (const m of await mistakesAt(e.fen, e.known)) results.push({ ...m, fen: e.fen, path: e.path, moves: moveText(e.path), learner: e.learner, lines: [...e.lines] });
		if (++n % 20 === 0) {
			save();
			process.stdout.write(`  ${summary.slug}: ${n}/${positions.size} positions\n`);
		}
	}
	results.sort((a, b) => score(b) - score(a));
	fs.writeFileSync(path.join(OUT, `${summary.slug}.json`), JSON.stringify(results, null, 1));
	reports.push({ name: summary.title, results });
	console.log(`✓ ${summary.slug}: ${positions.size} positions, ${results.length} human mistakes found`);
}

// ---------- the opening tree from the start position ----------
if (want('opening')) {
	const results = [];
	const seen = new Set();
	const queue = [{ fen: new Chess().fen(), path: [] }];
	while (queue.length) {
		const node = queue.shift();
		const k = epd(node.fen);
		if (seen.has(k)) continue;
		seen.add(k);
		const turn = node.fen.split(' ')[1] === 'w' ? 'white' : 'black';
		const learner = turn === 'white' ? 'black' : 'white';
		for (const m of await mistakesAt(node.fen, new Set())) results.push({ ...m, fen: node.fen, path: node.path, moves: moveText(node.path), learner, lines: [] });
		if (node.path.length >= TREE_PLIES) continue;
		// expand the most popular sound human moves (by the strongest Maia, so the tree stays mainstream)
		const pol = (await humanPolicy(node.fen))[1500];
		const top = Object.entries(pol)
			.sort((a, b) => b[1] - a[1])
			.slice(0, TREE_WIDTH);
		for (const [uci] of top) {
			const r = await judge(node.fen, uci);
			if (r.best - r.move >= MIN_LOSS) continue; // mistakes are leaves: that's where the punishment starts
			const c = new Chess(node.fen);
			const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
			queue.push({ fen: c.fen(), path: [...node.path, mv.san] });
		}
		if (seen.size % 20 === 0) {
			save();
			process.stdout.write(`  opening: ${seen.size} positions, ${queue.length} queued\n`);
		}
	}
	results.sort((a, b) => score(b) - score(a));
	fs.writeFileSync(path.join(OUT, 'opening.json'), JSON.stringify(results, null, 1));
	reports.push({ name: 'Opening tree (from move 1)', results });
	console.log(`✓ opening: ${seen.size} positions, ${results.length} human mistakes found`);
}

save();
for (const m of Object.values(maias)) m.quit();
sf?.quit();

// ---------- report ----------
const pct = (x) => `${Math.round(x * 100)}%`;
let md = `# Mined human mistakes\n\nGenerated by \`scripts/mine-maia.mjs\`. P = Maia's predicted probability that a player of that rating plays the move. Loss = Stockfish depth ${DEPTH}, in centipawns, from the mover's side.\n`;
for (const r of reports) {
	md += `\n## ${r.name}\n\n| # | After | Move | 1100 | 1500 | 1900 | Loss | Punish with |\n|---|---|---|---|---|---|---|---|\n`;
	r.results.slice(0, 40).forEach((m, i) => {
		md += `| ${i + 1} | ${m.moves || '(start)'} | **${m.san}** | ${pct(m.p[1100])} | ${pct(m.p[1500])} | ${pct(m.p[1900])} | ${m.loss} | ${m.refutation.slice(0, 5).join(' ')} |\n`;
	});
}
const reportFile = path.join(OUT, only.length ? `REPORT-${only.join('-')}.md` : 'REPORT.md');
fs.writeFileSync(reportFile, md);
console.log(`Report: ${path.relative(ROOT, reportFile)}`);
