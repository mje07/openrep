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
