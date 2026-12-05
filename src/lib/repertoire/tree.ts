// Merges a course's lines (or several courses for the same colour) into one position graph.
// Positions are keyed by EPD (FEN without move counters), so transpositions meet.
import type { Color, Course, LineKind, LineMove, LineRef } from '#lib/types';

export interface TreeMove {
	san: string;
	uci: string;
	color: Color;
	fen: string;
	comment?: string;
	mistake: boolean;
	/** strongest kind among the lines through this move (main > alternative > trap > mistake) */
	kind: LineKind;
	/** lines that play this move from this position */
	lines: LineRef[];
}

export interface TreeNode {
	fen: string;
	moves: TreeMove[];
}

export interface RepTree {
	side: Color;
	nodes: Map<string, TreeNode>;
	/** every line with its full move list, for coverage checks */
	lines: { ref: LineRef; title: string; startFen: string; moves: LineMove[] }[];
}

export const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

const RANK: Record<LineKind, number> = { main: 0, alternative: 1, trap: 2, mistake: 3 };

export function buildTree(courses: Course[]): RepTree {
	if (!courses.length) throw new Error('buildTree needs at least one course');
	const side = courses[0].side;
	const nodes = new Map<string, TreeNode>();
	const lines: RepTree['lines'] = [];
	for (const course of courses) {
		if (course.side !== side) throw new Error(`Cannot merge a ${course.side} course into a ${side} repertoire`);
		for (const ch of course.chapters) {
			for (const v of ch.variations) {
				const ref = { course: course.slug, variation: v.id };
				lines.push({ ref, title: v.title, startFen: v.startFen, moves: v.moves });
				let fen = v.startFen;
				for (const m of v.moves) {
					const k = epd(fen);
					let node = nodes.get(k);
					if (!node) nodes.set(k, (node = { fen, moves: [] }));
					let tm = node.moves.find((x) => x.uci === m.uci);
					if (!tm) {
						tm = { san: m.san, uci: m.uci, color: m.color, fen: m.fen, comment: m.comment, mistake: !!m.mistake, kind: v.kind ?? 'main', lines: [] };
						node.moves.push(tm);
					}
					tm.comment ??= m.comment;
					if (m.mistake) tm.mistake = true;
					if (RANK[v.kind ?? 'main'] < RANK[tm.kind]) tm.kind = v.kind ?? 'main';
					tm.lines.push(ref);
					fen = m.fen;
				}
			}
		}
	}
	return { side, nodes, lines };
}

export function nodeAt(tree: RepTree, fen: string): TreeNode | undefined {
	return tree.nodes.get(epd(fen));
}

/** The repertoire's move(s) for the learner in this position. */
export function bookMoves(tree: RepTree, fen: string): TreeMove[] {
	return (nodeAt(tree, fen)?.moves ?? []).filter((m) => m.color === tree.side);
}

/** Opponent replies the repertoire prepares for in this position. */
export function opponentReplies(tree: RepTree, fen: string): TreeMove[] {
	return (nodeAt(tree, fen)?.moves ?? []).filter((m) => m.color !== tree.side);
}

export interface PickOptions {
	/** extra weight multiplier for trap / mistake replies, so learners get to punish them */
	mistakeBoost?: number;
	/** club popularity per uci (0–1) for this position, when known */
	popularity?: Record<string, number>;
	random?: () => number;
}

/** Choose an opponent reply from the book, weighted by popularity (or by how many lines cover it). */
export function pickReply(tree: RepTree, fen: string, opts: PickOptions = {}): TreeMove | undefined {
	const replies = opponentReplies(tree, fen);
	if (!replies.length) return undefined;
	const boost = opts.mistakeBoost ?? 1;
	const weights = replies.map((r) => {
		const base = opts.popularity?.[r.uci] ?? r.lines.length;
		return Math.max(0.05, base) * (r.mistake || r.kind === 'trap' || r.kind === 'mistake' ? boost : 1);
	});
	const total = weights.reduce((a, b) => a + b, 0);
	let x = (opts.random ?? Math.random)() * total;
	for (let i = 0; i < replies.length; i++) {
		x -= weights[i];
		if (x <= 0) return replies[i];
	}
	return replies[replies.length - 1];
}

/**
 * Lines whose every move was played in the game (by position + move, so transpositions count).
 * `played` holds "epd|uci" keys.
 */
export function coveredLines(tree: RepTree, played: Set<string>): LineRef[] {
	return tree.lines
		.filter((l) => {
			let fen = l.startFen;
			for (const m of l.moves) {
				if (!played.has(`${epd(fen)}|${m.uci}`)) return false;
				fen = m.fen;
			}
			return true;
		})
		.map((l) => l.ref);
}

/** Lines that pass through a given position + move (used to attribute mistakes). */
export function linesThrough(tree: RepTree, fen: string, uci?: string): LineRef[] {
	const node = nodeAt(tree, fen);
	if (!node) return [];
	const ms = uci ? node.moves.filter((m) => m.uci === uci) : node.moves;
	const seen = new Set<string>();
	return ms.flatMap((m) => m.lines).filter((r) => (seen.has(r.course + '/' + r.variation) ? false : (seen.add(r.course + '/' + r.variation), true)));
}
