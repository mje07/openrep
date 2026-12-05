// Compiles /content/courses/<slug>/{course.json, *.pgn} into JSON the app loads.
// Every move is replayed with chess.js, so an illegal or mistyped move fails the build.
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { splitGames, parseGame, parseComment } from './pgn.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'content', 'courses');
const ECO_DIR = path.join(ROOT, 'content', 'eco');
const OUT = path.join(ROOT, 'src', 'lib', 'generated');

const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');

/** Lichess chess-openings (CC0) name lookup by position, if the TSVs are present. */
function loadEco() {
	const map = new Map();
	if (!fs.existsSync(ECO_DIR)) return map;
	for (const f of fs.readdirSync(ECO_DIR).filter((f) => f.endsWith('.tsv'))) {
		const lines = fs.readFileSync(path.join(ECO_DIR, f), 'utf8').split('\n').slice(1);
		for (const line of lines) {
			const [eco, name, pgn] = line.split('\t');
			if (!pgn) continue;
			const chess = new Chess();
			try {
				for (const tok of pgn.split(/\s+/)) if (!/^\d+\.$/.test(tok) && tok) chess.move(tok);
			} catch {
				continue;
			}
			map.set(epd(chess.fen()), { eco, name });
		}
	}
	return map;
}

function slugify(s) {
	return s
		.toLowerCase()
		.replace(/['’]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

export function compileVariation(raw, side, ecoMap, where) {
	const { headers, tokens } = parseGame(raw);
	const title = headers.Title ?? headers.Variation;
	if (!title) throw new Error(`${where}: variation is missing a [Title "..."] header`);
	const id = headers.Id ?? slugify(title);
	const chess = new Chess(headers.FEN);
	const startFen = chess.fen();
	const moves = [];
	let intro = null;
	let lastName = null;
	for (const tok of tokens) {
		if (tok.type === 'comment') {
			const c = parseComment(tok.value);
			if (moves.length === 0) intro = c;
			else {
				const m = moves[moves.length - 1];
				m.comment = [m.comment, c.text].filter(Boolean).join(' ');
				if (c.arrows.length) m.arrows = [...(m.arrows ?? []), ...c.arrows];
				if (c.circles.length) m.circles = [...(m.circles ?? []), ...c.circles];
			}
			continue;
		}
		let mv;
		try {
			mv = chess.move(tok.value);
		} catch {
			throw new Error(`${where} "${title}": illegal move "${tok.value}" after ${moves.map((m) => m.san).join(' ') || 'start'}`);
		}
		const fen = chess.fen();
		const op = ecoMap.get(epd(fen));
		const entry = {
			san: mv.san,
			uci: mv.from + mv.to + (mv.promotion ?? ''),
			color: mv.color === 'w' ? 'white' : 'black',
			fen
		};
		if (op && op.name !== lastName) {
			entry.opening = `${op.eco} ${op.name}`;
			lastName = op.name;
		}
		moves.push(entry);
	}
	if (moves.length < 2) throw new Error(`${where} "${title}": too short`);
	const userMoves = moves.filter((m) => m.color === side).length;
	const uncommented = moves.filter((m) => m.color === side && !m.comment).length;
	return {
		id,
		title,
		summary: headers.Summary ?? null,
		startFen,
		intro,
		moves,
		userMoves,
		uncommented
	};
}

export function build() {
	const ecoMap = loadEco();
	fs.mkdirSync(path.join(OUT, 'courses'), { recursive: true });
	const index = [];
	let warnings = 0;
	for (const slug of fs.readdirSync(SRC).sort()) {
		const dir = path.join(SRC, slug);
		if (!fs.statSync(dir).isDirectory()) continue;
		const meta = JSON.parse(fs.readFileSync(path.join(dir, 'course.json'), 'utf8'));
		const ids = new Set();
		const known = new Map(); // "position|san" -> comment, so repeated moves reuse their explanation
		const chapters = meta.chapters.map((ch, ci) => {
			const text = fs.readFileSync(path.join(dir, ch.file), 'utf8');
			const variations = splitGames(text).map((g, gi) =>
				compileVariation(g, meta.side, ecoMap, `${slug}/${ch.file}#${gi + 1}`)
			);
			for (const v of variations) {
				let prev = v.startFen;
				for (const m of v.moves) {
					const key = epd(prev) + '|' + m.san;
					if (m.comment) {
						if (!known.has(key)) known.set(key, m.comment);
					} else if (known.has(key)) {
						m.comment = known.get(key);
						if (m.color === meta.side) v.uncommented--;
					}
					prev = m.fen;
				}
				if (ids.has(v.id)) throw new Error(`${slug}: duplicate variation id "${v.id}"`);
				ids.add(v.id);
				if (v.uncommented > 0) {
					warnings++;
					const missing = v.moves.map((m, i) => (m.color === meta.side && !m.comment ? `${Math.floor(i / 2) + 1}${m.color === 'white' ? '.' : '...'}${m.san}` : null)).filter(Boolean);
					console.warn(`  ! ${slug}/${v.id}: no explanation for ${missing.join(', ')}`);
				}
				delete v.uncommented;
			}
			return { id: ch.id ?? slugify(ch.title), index: ci + 1, title: ch.title, summary: ch.summary ?? '', variations };
		});
		const { chapters: _c, ...rest } = meta;
		const course = { ...rest, slug, chapters };
		fs.writeFileSync(path.join(OUT, 'courses', `${slug}.json`), JSON.stringify(course));
		const variationCount = chapters.reduce((n, c) => n + c.variations.length, 0);
		const moveCount = chapters.reduce((n, c) => n + c.variations.reduce((k, v) => k + v.userMoves, 0), 0);
		index.push({
			...rest,
			slug,
			chapterCount: chapters.length,
			variationCount,
			moveCount,
			previewFen: chapters[0].variations[0].moves[Math.min(5, chapters[0].variations[0].moves.length - 1)].fen,
			variationIds: chapters.flatMap((c) => c.variations.map((v) => v.id))
		});
		console.log(`  ✓ ${slug}: ${chapters.length} chapters, ${variationCount} variations, ${moveCount} moves to learn`);
	}
	index.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
	fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
	console.log(`Built ${index.length} courses${warnings ? ` (${warnings} warnings)` : ''}${ecoMap.size ? `, ${ecoMap.size} ECO names` : ', no ECO data (run npm run fetch-eco)'}.`);
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('build-content.mjs')) {
	try {
		build();
	} catch (e) {
		console.error(`✗ ${e.message}`);
		process.exit(1);
	}
}
