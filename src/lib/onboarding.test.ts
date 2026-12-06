import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { recommend } from './onboarding';

const slugs = fs.readdirSync('content/courses').filter((f) => fs.existsSync(`content/courses/${f}/course.json`));

describe('onboarding recommendation', () => {
	it('always recommends one course per slot, all of which exist', () => {
		for (const rating of ['new', 'u800', '800-1400', '1400-1800', '1800+'] as const)
			for (const whiteFirst of ['e4', 'd4'] as const)
				for (const style of ['solid', 'sharp'] as const) {
					const { picks, dailyGoal } = recommend({ rating, whiteFirst, style });
					const roles = ['white', 'vs-e4', 'vs-d4', ...(rating === '1400-1800' || rating === '1800+' ? [] : ['skills'])];
					expect(picks.map((p) => p.role)).toEqual(roles);
					for (const p of picks) expect(slugs).toContain(p.slug);
					expect(dailyGoal).toBeGreaterThan(0);
				}
	});

	it('matches the answers', () => {
		expect(recommend({ rating: 'u800', whiteFirst: 'e4', style: 'solid' }).picks.map((p) => p.slug)).toEqual(['italian', 'caro-kann', 'kings-indian', 'punish-bad-moves']);
		expect(recommend({ rating: '1800+', whiteFirst: 'd4', style: 'sharp' }).picks.map((p) => p.slug)).toEqual(['queens-gambit', 'sicilian-dragon', 'kings-indian']);
		expect(recommend({ rating: '800-1400', whiteFirst: 'e4', style: 'sharp' }).picks[1].slug).toBe('scandinavian');
	});
});
