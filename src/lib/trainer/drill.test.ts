import { describe, it, expect } from 'vitest';
import { Drill } from './drill';
import { gradeDrill } from '#lib/progress/grading';
import { levelInfo, xpForLevel } from '#lib/progress/levels';
import type { LineMove } from '#lib/types';

const m = (uci: string, color: 'white' | 'black'): LineMove => ({ san: uci, uci, color, fen: '' });
const line = [m('e2e4', 'white'), m('e7e5', 'black'), m('g1f3', 'white'), m('b8c6', 'black'), m('f1c4', 'white')];

describe('Drill', () => {
	it('advances through a perfect run', () => {
		const d = new Drill(line, 'white');
		expect(d.isUserTurn).toBe(true);
		expect(d.attempt('e2e4')).toEqual({ kind: 'correct', done: false });
		expect(d.advanceOpponent()?.uci).toBe('e7e5');
		expect(d.attempt('g1f3').kind).toBe('correct');
		d.advanceOpponent();
		expect(d.attempt('f1c4')).toEqual({ kind: 'correct', done: true });
		expect(d.mistakes).toBe(0);
		expect(d.done).toBe(true);
	});

	it('escalates hints on repeated mistakes and reveals on the third', () => {
		const d = new Drill(line, 'white');
		const r1 = d.attempt('d2d4');
		expect(r1.kind === 'wrong' && r1.hint).toBe(1);
		const r2 = d.attempt('c2c4');
		expect(r2.kind === 'wrong' && r2.hint).toBe(2);
		d.attempt('g1f3');
		expect(d.revealed).toBe(true);
		expect(d.mistakesByPly[0]).toBe(3);
		expect(d.attempt('e2e4').kind).toBe('correct');
		expect(d.hint).toBe(0);
	});

	it('works for the black side', () => {
		const d = new Drill(line, 'black');
		expect(d.isUserTurn).toBe(false);
		expect(d.attempt('e7e5').kind).toBe('not-your-turn');
		d.advanceOpponent();
		expect(d.attempt('e7e5').kind).toBe('correct');
		expect(d.userMoves).toBe(2);
	});
});

describe('grading', () => {
	it('maps performance to FSRS grades', () => {
		expect(gradeDrill({ mistakes: 0, revealed: false, userMoves: 5, ms: 30000, reps: 0 })).toBe(3);
		expect(gradeDrill({ mistakes: 0, revealed: false, userMoves: 5, ms: 5000, reps: 2 })).toBe(4);
		expect(gradeDrill({ mistakes: 1, revealed: false, userMoves: 5, ms: 5000, reps: 2 })).toBe(2);
		expect(gradeDrill({ mistakes: 1, revealed: true, userMoves: 5, ms: 5000, reps: 2 })).toBe(1);
	});
});

describe('levels', () => {
	it('computes level thresholds', () => {
		expect(xpForLevel(1)).toBe(0);
		expect(xpForLevel(2)).toBe(100);
		expect(levelInfo(0).level).toBe(1);
		expect(levelInfo(99).level).toBe(1);
		expect(levelInfo(100).level).toBe(2);
		expect(levelInfo(260).level).toBe(3);
	});
});
