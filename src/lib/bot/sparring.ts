// Sparring game logic: the bot plays the opponent's side of your repertoire, sometimes picking the
// mistakes and traps the course prepares you for, then hands over to the engine when theory runs out.
// Independent of the UI so it can be unit tested.
import { bookMoves, coveredLines, epd, linesThrough, opponentReplies, pickReply, type RepTree, type TreeMove } from '#lib/repertoire/tree';
import type { LineRef } from '#lib/types';

export type LearnerResult =
	/** matched the repertoire */
	| { kind: 'book'; move: TreeMove; punished: boolean; endOfBook: boolean }
	/** left the repertoire while it still had an answer */
	| { kind: 'deviation'; expected: TreeMove[] }
	/** already out of book */
	| { kind: 'free' };

export interface SparOptions {
	/** weight multiplier for opponent mistakes/traps (1 = as often as other replies) */
	mistakeBoost: number;
	/** rating band for Maia-weighted replies */
	band?: string;
	random?: () => number;
}

export class SparGame {
	inBook = true;
	bookMoves = 0;
	bookHits = 0;
	punished = 0;
	/** the bot just played a move tagged as a mistake: the learner should punish it */
	punishPending = false;
	/** learner reached the end of the repertoire without leaving it */
	reachedEnd = false;
	played = new Set<string>();
	deviations: { ref: LineRef; ply: number }[] = [];
	ply = 0;

	constructor(
		readonly tree: RepTree,
		private opts: SparOptions
	) {}

	/** The learner played `uci` from `fen`. */
	learnerMove(fen: string, uci: string): LearnerResult {
		if (!this.inBook) return { kind: 'free' };
		const book = bookMoves(this.tree, fen);
		if (!book.length) {
			this.endBook(true);
			return { kind: 'free' };
		}
		this.bookMoves++;
		const hit = book.find((m) => m.uci === uci || m.uci.startsWith(uci));
		if (!hit) {
			const ref = linesThrough(this.tree, fen, book[0].uci)[0];
			if (ref) this.deviations.push({ ref, ply: this.plyInLine(ref, fen) });
			return { kind: 'deviation', expected: book };
		}
		this.bookHits++;
		const punished = this.punishPending;
		if (punished) this.punished++;
		this.punishPending = false;
		this.played.add(`${epd(fen)}|${hit.uci}`);
		this.ply++;
		const endOfBook = !opponentReplies(this.tree, hit.fen).length;
		if (endOfBook) this.endBook(true);
		return { kind: 'book', move: hit, punished, endOfBook };
	}

	/** After a deviation the learner chose to play on: the rest of the game is free play. */
	playOn() {
		this.endBook(false);
	}

	/** Bot's reply from the book, or undefined when the engine should take over. */
	botBookMove(fen: string): TreeMove | undefined {
		if (!this.inBook) return undefined;
		const m = pickReply(this.tree, fen, { mistakeBoost: this.opts.mistakeBoost, band: this.opts.band, random: this.opts.random });
		if (!m) {
			this.endBook(true);
			return undefined;
		}
		this.played.add(`${epd(fen)}|${m.uci}`);
		this.ply++;
		this.punishPending = m.mistake;
		return m;
	}

	/** Lines whose every move appeared in this game. */
	covered(): LineRef[] {
		return coveredLines(this.tree, this.played);
	}

	get perfect(): boolean {
		return this.reachedEnd && this.deviations.length === 0;
	}

	private endBook(reached: boolean) {
		if (!this.inBook) return;
		this.inBook = false;
		this.reachedEnd = reached && this.deviations.length === 0;
	}

	/** Index of the learner's move within the line (for "trouble spot" counters). */
	private plyInLine(ref: LineRef, fen: string): number {
		const line = this.tree.lines.find((l) => l.ref.course === ref.course && l.ref.variation === ref.variation);
		if (!line) return 0;
		const k = epd(fen);
		let f = line.startFen;
		for (let i = 0; i < line.moves.length; i++) {
			if (epd(f) === k) return i;
			f = line.moves[i].fen;
		}
		return 0;
	}
}
