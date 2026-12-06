import { describe, expect, it } from 'vitest';
import { buildTree, bookMoves, coveredLines, epd, linesThrough, opponentReplies, pickReply } from './tree';
import type { Course, LineMove, Variation } from '#lib/types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const AFTER_C5 = 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const AFTER_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
const AFTER_NF3_C5 = 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';

const mv = (san: string, uci: string, color: 'white' | 'black', fen: string, extra: Partial<LineMove> = {}): LineMove => ({ san, uci, color, fen, ...extra });
const line = (id: string, moves: LineMove[], kind: Variation['kind'] = 'main'): Variation => ({ id, title: id, summary: null, kind, startFen: START, intro: null, moves, userMoves: 0 });

const course = (slug: string, variations: Variation[]): Course =>
	({ slug, side: 'white', chapters: [{ id: 'c', index: 1, title: 'c', summary: '', variations, study: null, quizzes: [] }] }) as unknown as Course;

const e4 = mv('e4', 'e2e4', 'white', AFTER_E4);
const italian = course('it', [
	line('e5', [e4, mv('e5', 'e7e5', 'black', AFTER_E5), mv('Nf3', 'g1f3', 'white', AFTER_NF3)]),
	line('c5', [e4, mv('c5', 'c7c5', 'black', AFTER_C5, { mistake: true }), mv('Nf3', 'g1f3', 'white', AFTER_NF3_C5)], 'trap')
]);

describe('repertoire tree', () => {
	const tree = buildTree([italian]);

	it('merges shared moves into one node', () => {
		expect(bookMoves(tree, START).map((m) => m.san)).toEqual(['e4']);
		expect(bookMoves(tree, START)[0].lines).toHaveLength(2);
		expect(opponentReplies(tree, AFTER_E4).map((m) => m.san).sort()).toEqual(['c5', 'e5']);
	});

	it('keys positions by EPD so move counters do not matter', () => {
		const sameWithOtherClock = AFTER_E4.replace(/ 0 1$/, ' 3 7');
		expect(epd(sameWithOtherClock)).toBe(epd(AFTER_E4));
		expect(opponentReplies(tree, sameWithOtherClock)).toHaveLength(2);
	});

	it('keeps line kind and mistake flags', () => {
		const c5 = opponentReplies(tree, AFTER_E4).find((m) => m.san === 'c5')!;
		expect(c5.mistake).toBe(true);
		expect(c5.kind).toBe('trap');
	});

	it('weights replies and boosts mistakes', () => {
		// random 0.99 picks the last-weighted reply; with a big boost that is the mistake
		const pickBoosted = pickReply(tree, AFTER_E4, { mistakeBoost: 100, random: () => 0.5 });
		expect(pickBoosted?.san).toBe('c5');
		const pickPopular = pickReply(tree, AFTER_E4, { popularity: { e7e5: 0.9, c7c5: 0.1 }, random: () => 0.5 });
		expect(pickPopular?.san).toBe('e5');
		expect(pickReply(tree, AFTER_NF3)).toBeUndefined();
	});

	it('finds covered lines and lines through a move', () => {
		const played = new Set([`${epd(START)}|e2e4`, `${epd(AFTER_E4)}|e7e5`, `${epd(AFTER_E5)}|g1f3`]);
		expect(coveredLines(tree, played)).toEqual([{ course: 'it', variation: 'e5' }]);
		expect(linesThrough(tree, AFTER_E4, 'c7c5')).toEqual([{ course: 'it', variation: 'c5' }]);
	});

	it('refuses to mix colours', () => {
		const black = { ...italian, side: 'black' } as Course;
		expect(() => buildTree([italian, black])).toThrow();
	});
});

describe('mixed courses and human frequencies', () => {
	const blackLine = line('vs-e4', [e4, mv('e5', 'e7e5', 'black', AFTER_E5)]);
	const mixed = {
		slug: 'punish',
		side: 'white',
		mixed: true,
		chapters: [
			{ id: 'w', index: 1, title: 'w', summary: '', side: 'white', variations: [line('w1', [e4, mv('c5', 'c7c5', 'black', AFTER_C5, { mistake: true, humanFreq: { '1100': 0.3 } }), mv('Nf3', 'g1f3', 'white', AFTER_NF3_C5)])], study: null, quizzes: [] },
			{ id: 'b', index: 2, title: 'b', summary: '', side: 'black', variations: [blackLine], study: null, quizzes: [] }
		]
	} as unknown as Course;

	it('keeps only the chapters for the requested side', () => {
		const w = buildTree([mixed], 'white');
		expect(w.lines.map((l) => l.ref.variation)).toEqual(['w1']);
		const b = buildTree([mixed], 'black');
		expect(b.side).toBe('black');
		expect(b.lines.map((l) => l.ref.variation)).toEqual(['vs-e4']);
		expect(bookMoves(b, AFTER_E4).map((m) => m.san)).toEqual(['e5']);
	});

	it('refuses a mixed course without an explicit side', () => {
		expect(() => buildTree([mixed])).toThrow();
	});

	it('weights replies by Maia frequency for the rating band', () => {
		const t = buildTree([italian, mixed], 'white');
		const c5 = opponentReplies(t, AFTER_E4).find((m) => m.san === 'c5')!;
		expect(c5.humanFreq).toEqual({ '1100': 0.3 });
		// e5 has 1 line, c5 has 2 lines x (1 + 5*0.3) = 5 -> with random 0.3 of total 6, c5 is picked
		let picks = 0;
		for (let i = 0; i < 100; i++) if (pickReply(t, AFTER_E4, { band: '1100', random: () => i / 100 })?.san === 'c5') picks++;
		const plain = Array.from({ length: 100 }, (_, i) => pickReply(t, AFTER_E4, { random: () => i / 100 })?.san).filter((s) => s === 'c5').length;
		expect(picks).toBeGreaterThan(plain);
	});
});
