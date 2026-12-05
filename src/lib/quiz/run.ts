// Quiz state machine, independent of the UI so it can be unit tested.
import type { Quiz, LineMove } from '#lib/types';

export type AttemptResult =
	| { kind: 'correct'; done: boolean; played: LineMove | { san: string; uci: string } }
	| { kind: 'wrong'; feedback: string; level: 1 | 2 };

export class QuizRun {
	/** index into quiz.solution of the next move to be played */
	ply = 0;
	mistakes = 0;
	revealed = false;
	/** misses on the current move */
	tries = 0;
	done = false;
	/** choice quizzes: option indices tried */
	chosen: number[] = [];
	readonly learner: 'white' | 'black';

	constructor(readonly quiz: Quiz) {
		this.learner = quiz.solution[0]?.color ?? quiz.orientation;
	}

	get next(): LineMove | undefined {
		return this.quiz.solution[this.ply];
	}

	get learnerTurn(): boolean {
		return !this.done && !!this.next && this.next.color === this.learner;
	}

	/** Learner plays a move (UCI + SAN). */
	attempt(uci: string, san: string): AttemptResult {
		const exp = this.next;
		if (!exp || !this.learnerTurn) return { kind: 'wrong', feedback: 'Wait for your turn.', level: 1 };
		const matches = uci === exp.uci || exp.uci.startsWith(uci) || (this.ply === 0 && this.quiz.accept.includes(san));
		if (matches) {
			this.tries = 0;
			if (this.ply === 0 && uci !== exp.uci && !exp.uci.startsWith(uci)) {
				// an accepted alternative: the quiz is solved, the sequence (if any) ends here
				this.done = true;
				return { kind: 'correct', done: true, played: { san, uci } };
			}
			this.ply++;
			if (this.ply >= this.quiz.solution.length) this.done = true;
			return { kind: 'correct', done: this.done, played: exp };
		}
		this.mistakes++;
		this.tries++;
		const specific = this.ply === 0 ? this.quiz.wrong[san] : undefined;
		const level = this.tries >= 2 ? 2 : 1;
		const generic = level === 1 ? 'Not quite. Look again: which piece can do more here?' : `Still not it. Follow the arrow: ${exp.san}.`;
		return { kind: 'wrong', feedback: specific ?? generic, level };
	}

	/** Opponent reply in a punish sequence. */
	advanceOpponent(): LineMove | undefined {
		const exp = this.next;
		if (!exp || exp.color === this.learner) return undefined;
		this.ply++;
		if (this.ply >= this.quiz.solution.length) this.done = true;
		return exp;
	}

	reveal() {
		this.revealed = true;
	}

	/** Choice quiz: pick option i. */
	choose(i: number): { correct: boolean; why: string } {
		const o = this.quiz.options[i];
		if (!o || this.done) return { correct: false, why: '' };
		if (!this.chosen.includes(i)) this.chosen.push(i);
		if (o.correct) this.done = true;
		else this.mistakes++;
		return { correct: o.correct, why: o.why };
	}
}
