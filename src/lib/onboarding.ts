// First-run repertoire recommendation. Pure so it can be unit tested.
import type { RatingBand } from '#lib/settings.svelte';

export interface Answers {
	rating: RatingBand;
	whiteFirst: 'e4' | 'd4';
	style: 'solid' | 'sharp';
}

export interface Pick {
	slug: string;
	role: 'white' | 'vs-e4' | 'vs-d4' | 'skills';
	why: string;
}

const STRONG: RatingBand[] = ['1400-1800', '1800+'];

export const RATING_LABELS: Record<RatingBand, string> = {
	new: 'I just learned the rules',
	u800: 'Under 800',
	'800-1400': '800 – 1400',
	'1400-1800': '1400 – 1800',
	'1800+': '1800+'
};

export const DAILY_GOAL: Record<RatingBand, number> = { new: 30, u800: 40, '800-1400': 60, '1400-1800': 80, '1800+': 100 };

export function recommend(a: Answers): { picks: Pick[]; dailyGoal: number } {
	const strong = STRONG.includes(a.rating);
	const picks: Pick[] = [];

	if (a.whiteFirst === 'e4') {
		picks.push(
			a.style === 'solid'
				? { slug: 'italian', role: 'white', why: 'Natural development, a clear plan and lots of traps for your opponents to fall into. The classic first repertoire.' }
				: { slug: 'vienna', role: 'white', why: 'Aggressive and surprising: quick f4 breaks and attacking chances right from the opening.' }
		);
	} else {
		picks.push(
			a.style === 'solid' && !strong
				? { slug: 'london', role: 'white', why: 'The same easy setup against almost everything, so you spend your energy on the middlegame instead of memorising.' }
				: { slug: 'queens-gambit', role: 'white', why: 'Principled pressure in the centre. It grows with you all the way to master level.' }
		);
	}

	if (a.style === 'solid') {
		picks.push({ slug: 'caro-kann', role: 'vs-e4', why: 'Rock-solid structure and a clear plan against 1.e4. Hard for club players to crack.' });
	} else if (strong) {
		picks.push({ slug: 'sicilian-dragon', role: 'vs-e4', why: 'Sharp, double-edged play where you fight for the win as Black. Opposite-side attacks guaranteed.' });
	} else {
		picks.push({ slug: 'scandinavian', role: 'vs-e4', why: 'You decide the game from move one, and the plans are simple to learn. A great weapon at club level.' });
	}

	picks.push({ slug: 'kings-indian', role: 'vs-d4', why: 'One flexible setup against 1.d4, the London and most other quiet openings, with a kingside attack to look forward to.' });

	if (!STRONG.includes(a.rating))
		picks.push({ slug: 'punish-bad-moves', role: 'skills', why: "Your opponents won't always play the book. Learn to spot and punish the mistakes club players really make, found with Maia, an engine trained to play like humans at your level." });

	return { picks, dailyGoal: DAILY_GOAL[a.rating] };
}

export const ROLE_LABEL: Record<Pick['role'], string> = { white: 'As White', 'vs-e4': 'Against 1.e4', 'vs-d4': 'Against 1.d4', skills: 'Skills' };
