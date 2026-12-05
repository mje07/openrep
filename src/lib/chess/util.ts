import { Chess, SQUARES, type Square } from 'chess.js';
import type { Color } from '#lib/types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Legal destinations for each square, in chessground's format. */
export function legalDests(fen: string): Map<string, string[]> {
	const chess = new Chess(fen);
	const dests = new Map<string, string[]>();
	for (const s of SQUARES) {
		const ms = chess.moves({ square: s, verbose: true });
		if (ms.length) dests.set(s, ms.map((m) => m.to));
	}
	return dests;
}

export const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'black' : 'white');

export function inCheck(fen: string): boolean {
	return new Chess(fen).inCheck();
}

/** Play orig→dest on fen. Pawns promote to a queen unless another piece is given. */
export function tryMove(fen: string, orig: string, dest: string, promotion = 'q') {
	const chess = new Chess(fen);
	const piece = chess.get(orig as Square);
	const isPromo = piece?.type === 'p' && (dest[1] === '8' || dest[1] === '1');
	try {
		const m = chess.move({ from: orig, to: dest, promotion: isPromo ? promotion : undefined });
		return { san: m.san, uci: m.from + m.to + (m.promotion ?? ''), fen: chess.fen(), check: chess.inCheck(), over: chess.isGameOver(), mate: chess.isCheckmate() };
	} catch {
		return null;
	}
}

export function uciToSquares(uci: string): [string, string] {
	return [uci.slice(0, 2), uci.slice(2, 4)];
}

/** SAN -> UCI for a given position. */
export function sanToUci(fen: string, san: string): string | null {
	try {
		const m = new Chess(fen).move(san);
		return m.from + m.to + (m.promotion ?? '');
	} catch {
		return null;
	}
}

/** Pretty move number prefix for a ply index (0-based) from a start FEN. */
export function moveNumber(startFen: string, ply: number): string {
	const parts = startFen.split(' ');
	const startMove = Number(parts[5] ?? 1);
	const blackStarts = parts[1] === 'b';
	const abs = ply + (blackStarts ? 1 : 0);
	const n = startMove + Math.floor(abs / 2);
	return abs % 2 === 0 ? `${n}.` : `${n}...`;
}
