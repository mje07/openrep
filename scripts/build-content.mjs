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

const KINDS = ['main', 'alternative', 'trap', 'mistake', 'model'];
function kindOf(k, where) {
	if (!k) return 'main';
	if (!KINDS.includes(k)) throw new Error(`${where}: unknown Kind "${k}" (use ${KINDS.join('/')})`);
	return k;
}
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
				if (c.mistake) m.mistake = true;
				if (c.theory) m.theory = true;
				if (c.maia) m.maiaTarget = true;
				if (c.pause) m.pause = c.pause;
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
		if (tok.mistake) entry.mistake = true;
		if (op && op.name !== lastName) {
			entry.opening = `${op.eco} ${op.name}`;
			lastName = op.name;
		}
		moves.push(entry);
	}
	if (moves.length < 2) throw new Error(`${where} "${title}": too short`);
	if (headers.Maia) {
		// [Maia "1100=0.24,1500=0.15,1900=0.06"]: how often club players play the line's first opponent mistake
		const freq = Object.fromEntries(headers.Maia.split(",").map((kv) => { const [e, p] = kv.split("=").map((s) => s.trim()); if (!/^[0-9]{4}$/.test(e) || isNaN(Number(p))) throw new Error(`${where}: bad [Maia] value "${headers.Maia}"`); return [e, Number(p)]; }));
		const target = moves.find((m) => m.maiaTarget) ?? moves.find((m) => m.color !== side && m.mistake);
		if (!target) throw new Error(`${where} "${title}": [Maia] needs an opponent move tagged ? or [%mistake]`);
		target.humanFreq = freq;
	}
	const userMoves = moves.filter((m) => m.color === side).length;
	const uncommented = moves.filter((m) => m.color === side && !m.comment).length;
	return {
		id,
		title,
		summary: headers.Summary ?? null,
		kind: kindOf(headers.Kind, where),
		startFen,
		intro,
		moves,
		userMoves,
		uncommented
	};
}

const words = (s) => (s ? s.split(/\s+/).filter(Boolean).length : 0);

/** A study is a PGN file of ordered segments; comments are the narration. */
export function compileStudy(text, side, ecoMap, where, title) {
	const segments = splitGames(text).map((g, gi) => {
		const { headers } = parseGame(g);
		const v = compileVariation(g, side, ecoMap, `${where}#${gi + 1}`);
		const players = headers.White && headers.Black ? `${headers.White} – ${headers.Black}` : null;
		const caption = headers.Caption ?? (players ? [players, [headers.Event, headers.Date?.slice(0, 4)].filter(Boolean).join(' ')].filter(Boolean).join(', ') : null);
		return { title: v.title, caption, kind: headers.Kind === 'model' ? 'model' : 'lesson', startFen: v.startFen, intro: v.intro, moves: v.moves };
	});
	// ~160 words per minute of narration plus a beat per move
	const w = segments.reduce((n, s) => n + words(s.intro?.text) + s.moves.reduce((k, m) => k + words(m.comment), 0), 0);
	const plies = segments.reduce((n, s) => n + s.moves.length, 0);
	return { title, segments, minutes: Math.max(1, Math.round(w / 160 + (plies * 1.2) / 60)) };
}

function sanTokens(s) {
	return s
		.split(/\s+/)
		.filter((t) => t && !/^\d+\.+$/.test(t))
		.map((t) => t.replace(/^\d+\.+/, ''));
}

/** Quizzes: a JSON array per chapter. Every move is validated with chess.js. */
export function compileQuizzes(list, side, where, ids) {
	return list.map((q, qi) => {
		const at = `${where}[${qi}]${q.id ? ` "${q.id}"` : ''}`;
		const id = q.id ?? `${where.split('/').pop().replace(/\.json$/, '')}-${qi + 1}`;
		if (ids.has(id)) throw new Error(`${at}: duplicate quiz id "${id}"`);
		ids.add(id);
		if (!q.prompt) throw new Error(`${at}: missing "prompt"`);
		if (!q.explanation) throw new Error(`${at}: missing "explanation"`);
		const chess = new Chess(q.fen);
		let lastMove;
		if (q.moves) {
			for (const t of sanTokens(q.moves)) {
				try {
					const mv = chess.move(t);
					lastMove = mv.from + mv.to;
				} catch {
					throw new Error(`${at}: illegal move "${t}" in "moves"`);
				}
			}
		}
		const fen = chess.fen();
		const type = q.type ?? (q.options ? 'choice' : 'find-move');
		const toMove = chess.turn() === 'w' ? 'white' : 'black';
		const norm = (s) => {
			try {
				return new Chess(fen).move(s).san;
			} catch {
				throw new Error(`${at}: "${s}" is not legal in the quiz position`);
			}
		};
		const solution = [];
		if (type !== 'choice') {
			if (!q.solution) throw new Error(`${at}: missing "solution"`);
			const c = new Chess(fen);
			for (const t of sanTokens(q.solution)) {
				let mv;
				try {
					mv = c.move(t);
				} catch {
					throw new Error(`${at}: illegal move "${t}" in "solution"`);
				}
				solution.push({ san: mv.san, uci: mv.from + mv.to + (mv.promotion ?? ''), color: mv.color === 'w' ? 'white' : 'black', fen: c.fen() });
			}
			if (type === 'find-move' && solution.length !== 1) throw new Error(`${at}: a find-move quiz has exactly one solution move (use "punish" for sequences)`);
			if (type === 'punish' && solution.length % 2 === 0) throw new Error(`${at}: a punish sequence must end with the learner's move`);
		}
		const options = (q.options ?? []).map((o) => ({ text: o.text, correct: !!o.correct, why: o.why ?? '' }));
		if (type === 'choice') {
			if (options.length < 2 || options.length > 4) throw new Error(`${at}: a choice quiz needs 2–4 options`);
			if (!options.some((o) => o.correct)) throw new Error(`${at}: no option is marked correct`);
		}
		const marks = parseComment(q.marks ?? '');
		return {
			id,
			type,
			prompt: q.prompt,
			fen,
			lastMove,
			orientation: q.orientation ?? (type === 'choice' ? side : toMove),
			solution,
			accept: (q.accept ?? []).map(norm),
			wrong: Object.fromEntries(Object.entries(q.wrong ?? {}).map(([k, v]) => [norm(k), v])),
			options,
			explanation: q.explanation,
			arrows: marks.arrows,
			circles: marks.circles
		};
	});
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
		const quizIds = new Set();
		const known = new Map(); // "position|san" -> comment, so repeated moves reuse their explanation
		const chapters = meta.chapters.map((ch, ci) => {
			const side = ch.side ?? meta.side;
			if (side !== "white" && side !== "black") throw new Error(`${slug}/course.json: chapter "${ch.title}" has an invalid side`);
			const text = fs.readFileSync(path.join(dir, ch.file), 'utf8');
			const variations = splitGames(text).map((g, gi) =>
				compileVariation(g, side, ecoMap, `${slug}/${ch.file}#${gi + 1}`)
			);
			for (const v of variations) {
				let prev = v.startFen;
				for (const m of v.moves) {
					const key = epd(prev) + '|' + m.san;
					if (m.comment) {
						if (!known.has(key)) known.set(key, m.comment);
					} else if (known.has(key)) {
						m.comment = known.get(key);
						if (m.color === side) v.uncommented--;
					}
					prev = m.fen;
				}
				if (ids.has(v.id)) throw new Error(`${slug}: duplicate variation id "${v.id}"`);
				ids.add(v.id);
				if (v.uncommented > 0) {
					warnings++;
					const missing = v.moves.map((m, i) => (m.color === side && !m.comment ? `${Math.floor(i / 2) + 1}${m.color === 'white' ? '.' : '...'}${m.san}` : null)).filter(Boolean);
					console.warn(`  ! ${slug}/${v.id}: no explanation for ${missing.join(', ')}`);
				}
				delete v.uncommented;
			}
			const id = ch.id ?? slugify(ch.title);
			const study = ch.study ? compileStudy(fs.readFileSync(path.join(dir, ch.study), 'utf8'), side, ecoMap, `${slug}/${ch.study}`, ch.studyTitle ?? ch.title) : null;
			const quizzes = ch.quizzes ? compileQuizzes(JSON.parse(fs.readFileSync(path.join(dir, ch.quizzes), 'utf8')), side, `${slug}/${ch.quizzes}`, quizIds) : [];
			return { id, index: ci + 1, title: ch.title, summary: ch.summary ?? "", side, variations, study, quizzes };
		});
		const { chapters: _c, ...rest } = meta;
		if (!Array.isArray(rest.elo) || rest.elo.length !== 2) throw new Error(`${slug}/course.json: "elo" must be [min, max]`);
		rest.mixed = new Set(chapters.map((c) => c.side)).size > 1;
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
			variationIds: chapters.flatMap((c) => c.variations.map((v) => v.id)),
			quizCount: quizIds.size,
			quizIds: chapters.flatMap((c) => c.quizzes.map((q) => q.id)),
			studyMinutes: chapters.reduce((n, c) => n + (c.study?.minutes ?? 0), 0),
			studyIds: chapters.filter((c) => c.study).map((c) => c.id)
		});
		console.log(`  ✓ ${slug}: ${chapters.length} chapters, ${variationCount} lines, ${moveCount} moves, ${quizIds.size} quizzes, ${chapters.filter((c) => c.study).length} studies`);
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
