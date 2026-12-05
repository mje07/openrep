import type { LineMove, Color } from '#lib/types';

export type AttemptResult =
	| { kind: 'correct'; done: boolean }
	| { kind: 'wrong'; hint: 0 | 1 | 2; expected: LineMove }
	| { kind: 'not-your-turn' };

/**
 * Drill state machine for one line. The user plays `side`; opponent moves are
 * advanced with `advanceOpponent()`. Pure logic, no UI.
 */
export class Drill {
	ply = 0;
	mistakes = 0;
	revealed = false;
	mistakesByPly: Record<number, number> = {};
	/** wrong attempts at the current ply */
	tries = 0;
	readonly startedAt: number;

	constructor(
		readonly moves: LineMove[],
		readonly side: Color,
		now = Date.now()
	) {
		this.startedAt = now;
	}

	get done() {
		return this.ply >= this.moves.length;
	}
	get current(): LineMove | undefined {
		return this.moves[this.ply];
	}
	get isUserTurn() {
		return !this.done && this.current!.color === this.side;
	}
	get userMoves() {
		return this.moves.filter((m) => m.color === this.side).length;
	}

	/** Hint level for the current ply: 0 none, 1 highlight source square, 2 show arrow. */
	get hint(): 0 | 1 | 2 {
		return this.tries >= 2 ? 2 : this.tries === 1 ? 1 : 0;
	}

	attempt(uci: string): AttemptResult {
		if (!this.isUserTurn) return { kind: 'not-your-turn' };
		const expected = this.current!;
		// accept promotion to any piece only if line says so; compare squares + promo
		if (uci === expected.uci || (uci.length === 4 && expected.uci.startsWith(uci) && expected.uci.length === 5 && uci + 'q' === expected.uci)) {
			this.ply++;
			this.tries = 0;
			return { kind: 'correct', done: this.done };
		}
		this.tries++;
		this.mistakes++;
		this.mistakesByPly[this.ply] = (this.mistakesByPly[this.ply] ?? 0) + 1;
		if (this.tries >= 3) this.revealed = true;
		return { kind: 'wrong', hint: this.hint, expected };
	}

	/** Explicitly reveal the answer (counts as a miss). */
	reveal(): LineMove | undefined {
		if (!this.isUserTurn) return undefined;
		this.revealed = true;
		this.mistakesByPly[this.ply] = (this.mistakesByPly[this.ply] ?? 0) + 1;
		this.mistakes++;
		this.tries = Math.max(this.tries, 2);
		return this.current;
	}

	advanceOpponent(): LineMove | undefined {
		if (this.done || this.isUserTurn) return undefined;
		return this.moves[this.ply++];
	}
}
