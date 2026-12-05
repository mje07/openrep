import { describe, expect, it } from 'vitest';
import { QuizRun } from './run';
import { gradeQuiz } from '#lib/progress/grading';
import type { Quiz } from '#lib/types';

const base: Quiz = {
	id: 'q',
	type: 'find-move',
	prompt: '',
	fen: '',
	orientation: 'white',
	solution: [],
	accept: [],
	wrong: {},
	options: [],
	explanation: '',
	arrows: [],
	circles: []
};
const m = (san: string, uci: string, color: 'white' | 'black') => ({ san, uci, color, fen: '' });

describe('quiz run', () => {
	it('find-move: wrong, then specific feedback, then correct', () => {
		const r = new QuizRun({ ...base, solution: [m('Bxf7+', 'c4f7', 'white')], wrong: { 'Nxe5': 'That walks into ...Qg5!' } });
		const w1 = r.attempt('f3e5', 'Nxe5');
		expect(w1).toMatchObject({ kind: 'wrong', feedback: 'That walks into ...Qg5!', level: 1 });
		const w2 = r.attempt('d2d4', 'd4');
		expect(w2).toMatchObject({ kind: 'wrong', level: 2 });
		expect(r.attempt('c4f7', 'Bxf7+')).toMatchObject({ kind: 'correct', done: true });
		expect(r.mistakes).toBe(2);
	});

	it('find-move: an accepted alternative solves it', () => {
		const r = new QuizRun({ ...base, solution: [m('Nf3', 'g1f3', 'white')], accept: ['Nc3'] });
		expect(r.attempt('b1c3', 'Nc3')).toMatchObject({ kind: 'correct', done: true });
	});

	it('punish: learner and opponent alternate until the sequence ends', () => {
		const r = new QuizRun({
			...base,
			type: 'punish',
			solution: [m('Bxf7+', 'c4f7', 'white'), m('Kxf7', 'e8f7', 'black'), m('Qh5+', 'd1h5', 'white')]
		});
		expect(r.learnerTurn).toBe(true);
		expect(r.attempt('c4f7', 'Bxf7+')).toMatchObject({ kind: 'correct', done: false });
		expect(r.learnerTurn).toBe(false);
		expect(r.advanceOpponent()?.san).toBe('Kxf7');
		expect(r.attempt('d1h5', 'Qh5+')).toMatchObject({ kind: 'correct', done: true });
		expect(r.done).toBe(true);
	});

	it('punish: alternatives are only accepted for the first move', () => {
		const r = new QuizRun({ ...base, type: 'punish', accept: ['Qh5+'], solution: [m('Bxf7+', 'c4f7', 'white'), m('Kxf7', 'e8f7', 'black'), m('Qh5+', 'd1h5', 'white')] });
		r.attempt('c4f7', 'Bxf7+');
		r.advanceOpponent();
		expect(r.attempt('d1f3', 'Qf3+').kind).toBe('wrong');
	});

	it('choice: wrong options count as mistakes', () => {
		const r = new QuizRun({
			...base,
			type: 'choice',
			options: [
				{ text: 'a', correct: false, why: 'no' },
				{ text: 'b', correct: true, why: 'yes' }
			]
		});
		expect(r.choose(0)).toEqual({ correct: false, why: 'no' });
		expect(r.choose(1).correct).toBe(true);
		expect(r.done).toBe(true);
		expect(r.mistakes).toBe(1);
	});

	it('grades quizzes', () => {
		expect(gradeQuiz({ mistakes: 0, revealed: false, ms: 3000 })).toBe(4);
		expect(gradeQuiz({ mistakes: 0, revealed: false, ms: 20000 })).toBe(3);
		expect(gradeQuiz({ mistakes: 1, revealed: false, ms: 3000 })).toBe(2);
		expect(gradeQuiz({ mistakes: 0, revealed: true, ms: 3000 })).toBe(1);
	});
});
