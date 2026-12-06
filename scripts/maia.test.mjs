import { describe, expect, it } from 'vitest';
import { parsePolicy, normaliseCastling } from './maia.mjs';

const FIXTURE = [
	'info depth 1 seldepth 1 time 12 nodes 1 score cp -115 tbhits 0 pv e7e5',
	'info string b8a6  (34  ) N:       0 (+ 0) (P:  0.15%) (WL:  -.-----) (D: -.---) (M:  -.-) (Q: -0.04624) (U: 0.00263) (S: -0.04360) (V:  -.----) ',
	'info string d7d5  (293 ) N:       0 (+ 0) (P: 12.09%) (WL:  -.-----) (D: -.---) (M:  -.-) (Q: -0.04624) (U: 0.21100) (S:  0.16477) (V:  -.----) ',
	'info string e7e5  (322 ) N:       0 (+ 0) (P: 42.30%) (WL:  -.-----) (D: -.---) (M:  -.-) (Q: -0.04624) (U: 0.73813) (S:  0.69190) (V:  -.----) ',
	'info string node  (  20) N:       1 (+ 0) (P:  0.00%) (WL: -0.04391) (D: 0.038) (M:  0.0) (Q: -0.04391) (V: -0.0462) ',
	'bestmove e7e5'
];

describe('Lc0 / Maia output parsing', () => {
	it('reads move probabilities and ignores the node summary', () => {
		const p = parsePolicy(FIXTURE);
		expect(p).toEqual({ b8a6: 0.0015, d7d5: 0.1209, e7e5: 0.423 });
	});

	it('converts king-takes-rook castling to standard UCI', () => {
		const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
		expect(normaliseCastling('e1h1', fen)).toBe('e1g1');
		expect(normaliseCastling('e1a1', fen)).toBe('e1c1');
		expect(normaliseCastling('e8h8', fen.replace(' w ', ' b '))).toBe('e8g8');
		// a rook really moving e1->h1 (no king on e1) is left alone
		expect(normaliseCastling('e1h1', '4k3/8/8/8/8/8/8/4R2K w - - 0 1')).toBe('e1h1');
	});
});
