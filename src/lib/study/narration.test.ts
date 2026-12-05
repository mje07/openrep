import { describe, expect, it } from 'vitest';
import { readingMs, speakableSan, speakableText, Narrator } from './narration';

describe('narration', () => {
	it('reading time scales with words and rate', () => {
		const short = readingMs('Castle early.');
		const long = readingMs('Castle early, connect the rooks, and only then think about the pawn break in the centre of the board.');
		expect(long).toBeGreaterThan(short);
		expect(readingMs('Castle early.', 2)).toBeLessThan(short);
		expect(readingMs('')).toBe(1100);
	});

	it('turns notation into words', () => {
		expect(speakableSan('Nxf7+')).toBe('knight takes f7, check');
		expect(speakableSan('O-O')).toBe('castles');
		expect(speakableSan('exd5')).toBe('e takes d5');
		expect(speakableSan('Qh5#')).toBe('queen h5, checkmate');
		expect(speakableText('After 6.Nxf7 Kxf7 7.Qf3+ the king must come forward.')).toBe(
			'After knight takes f7 king takes f7 queen f3, check the king must come forward.'
		);
		expect(speakableText('Black answers 4...d5.')).toBe('Black answers d5.');
	});

	it('falls back to reading time without speech, and cancels cleanly', async () => {
		const n = new Narrator({ voice: () => true, voiceURI: () => '', rate: () => 50 });
		expect(await n.speak('Hello there.')).toBe(true);
		const p = n.speak('A much longer caption that would take a while to read out loud.');
		n.cancel();
		expect(await p).toBe(false);
	});
});
