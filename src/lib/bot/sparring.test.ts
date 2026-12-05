import { describe, expect, it } from 'vitest';
import { SparGame } from './sparring';
import { buildTree } from '#lib/repertoire/tree';
import type { Course, LineMove, Variation } from '#lib/types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const AFTER_F6 = 'rnbqkbnr/ppppp1pp/5p2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const AFTER_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
const AFTER_D4 = 'rnbqkbnr/ppppp1pp/5p2/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2';

const mv = (san: string, uci: string, color: 'white' | 'black', fen: string, extra: Partial<LineMove> = {}): LineMove => ({ san, uci, color, fen, ...extra });
const line = (id: string, moves: LineMove[], kind: Variation['kind'] = 'main'): Variation => ({ id, title: id, summary: null, kind, startFen: START, intro: null, moves, userMoves: 0 });
const course = {
	slug: 'it',
	side: 'white',
	chapters: [
		{
			id: 'c',
			index: 1,
			title: 'c',
			summary: '',
			study: null,
			quizzes: [],
			variations: [
				line('main', [mv('e4', 'e2e4', 'white', AFTER_E4), mv('e5', 'e7e5', 'black', AFTER_E5), mv('Nf3', 'g1f3', 'white', AFTER_NF3)]),
				line('blunder', [mv('e4', 'e2e4', 'white', AFTER_E4), mv('f6', 'f7f6', 'black', AFTER_F6, { mistake: true }), mv('d4', 'd2d4', 'white', AFTER_D4)], 'trap')
			]
		}
	]
} as unknown as Course;
const tree = buildTree([course]);

describe('sparring', () => {
	it('follows the book and reaches the end of the repertoire', () => {
		const g = new SparGame(tree, { mistakeBoost: 1, random: () => 0 }); // random 0 -> first reply (e5)
		expect(g.learnerMove(START, 'e2e4')).toMatchObject({ kind: 'book', endOfBook: false });
		expect(g.botBookMove(AFTER_E4)?.san).toBe('e5');
		const r = g.learnerMove(AFTER_E5, 'g1f3');
		expect(r).toMatchObject({ kind: 'book', endOfBook: true });
		expect(g.inBook).toBe(false);
		expect(g.perfect).toBe(true);
		expect(g.covered()).toEqual([{ course: 'it', variation: 'main' }]);
		expect(g.bookHits).toBe(2);
	});

	it('flags a deviation and lets the learner play on', () => {
		const g = new SparGame(tree, { mistakeBoost: 1, random: () => 0 });
		g.learnerMove(START, 'e2e4');
		g.botBookMove(AFTER_E4);
		const r = g.learnerMove(AFTER_E5, 'b1c3');
		expect(r.kind).toBe('deviation');
		if (r.kind === 'deviation') expect(r.expected[0].san).toBe('Nf3');
		expect(g.deviations).toEqual([{ ref: { course: 'it', variation: 'main' }, ply: 2 }]);
		g.playOn();
		expect(g.inBook).toBe(false);
		expect(g.perfect).toBe(false);
		expect(g.learnerMove(AFTER_E5, 'b1c3').kind).toBe('free');
	});

	it('counts a punished blunder', () => {
		const g = new SparGame(tree, { mistakeBoost: 50, random: () => 0.5 });
		g.learnerMove(START, 'e2e4');
		const bot = g.botBookMove(AFTER_E4);
		expect(bot?.san).toBe('f6');
		expect(g.punishPending).toBe(true);
		const r = g.learnerMove(AFTER_F6, 'd2d4');
		expect(r).toMatchObject({ kind: 'book', punished: true });
		expect(g.punished).toBe(1);
	});

	it('hands over to the engine when the bot has no book reply', () => {
		const g = new SparGame(tree, { mistakeBoost: 1 });
		expect(g.botBookMove(AFTER_NF3)).toBeUndefined();
		expect(g.inBook).toBe(false);
	});
});
