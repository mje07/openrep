import { courses } from '#lib/content';
import type { Progress } from './store.svelte';

export interface AchievementDef {
	id: string;
	title: string;
	description: string;
	icon: string;
	test: (p: Progress, ctx: { streak: number; courseStats: (slug: string) => { learned: number; total: number; mastered: number } }) => boolean;
}

const learnedCount = (p: Progress) => Object.values(p.lines).filter((l) => l.learnedAt || l.card).length;
const perfectCount = (p: Progress) => Object.values(p.lines).reduce((n, l) => n + l.perfect, 0);
const sideLearned = (p: Progress, side: 'white' | 'black') =>
	courses.some((c) => c.side === side && c.variationIds.some((v) => p.lines[`${c.slug}/${v}`]?.learnedAt));

export const ACHIEVEMENTS: AchievementDef[] = [
	{ id: 'first-line', title: 'First steps', description: 'Learn your first variation.', icon: '🌱', test: (p) => learnedCount(p) >= 1 },
	{ id: 'first-drill', title: 'From memory', description: 'Complete your first drill.', icon: '🧠', test: (p) => Object.values(p.lines).some((l) => l.drills > 0) },
	{ id: 'perfect', title: 'Flawless', description: 'Finish a drill without a single mistake.', icon: '✨', test: (p) => perfectCount(p) >= 1 },
	{ id: 'perfect-25', title: 'Sharpshooter', description: 'Finish 25 perfect drills.', icon: '🎯', test: (p) => perfectCount(p) >= 25 },
	{ id: 'lines-10', title: 'Getting serious', description: 'Learn 10 variations.', icon: '📘', test: (p) => learnedCount(p) >= 10 },
	{ id: 'lines-50', title: 'Theory buff', description: 'Learn 50 variations.', icon: '📚', test: (p) => learnedCount(p) >= 50 },
	{ id: 'both-sides', title: 'Two-faced', description: 'Learn lines with both White and Black.', icon: '☯️', test: (p) => sideLearned(p, 'white') && sideLearned(p, 'black') },
	{ id: 'course-complete', title: 'Course complete', description: 'Learn every variation in a course.', icon: '🏁', test: (_p, c) => courses.some((x) => { const s = c.courseStats(x.slug); return s.total > 0 && s.learned === s.total; }) },
	{ id: 'course-mastered', title: 'Grandmaster prep', description: 'Master every variation in a course (3+ week interval).', icon: '👑', test: (_p, c) => courses.some((x) => { const s = c.courseStats(x.slug); return s.total > 0 && s.mastered === s.total; }) },
	{ id: 'reviews-25', title: 'Spaced out', description: 'Complete 25 due reviews.', icon: '🔁', test: (p) => p.reviews >= 25 },
	{ id: 'streak-3', title: 'On a roll', description: 'Practise 3 days in a row.', icon: '🔥', test: (_p, c) => c.streak >= 3 },
	{ id: 'streak-7', title: 'Week warrior', description: 'Practise 7 days in a row.', icon: '⚡', test: (_p, c) => c.streak >= 7 },
	{ id: 'streak-30', title: 'Unstoppable', description: 'Practise 30 days in a row.', icon: '🏆', test: (_p, c) => c.streak >= 30 },
	{ id: 'xp-1000', title: 'Four digits', description: 'Earn 1,000 XP.', icon: '💎', test: (p) => p.xp >= 1000 },
	{ id: 'xp-5000', title: 'XP machine', description: 'Earn 5,000 XP.', icon: '🚀', test: (p) => p.xp >= 5000 },
	{ id: 'first-quiz', title: 'Quiz whiz', description: 'Solve your first quiz.', icon: '❓', test: (p) => Object.values(p.quizzes).some((q) => q.clean > 0) },
	{ id: 'quizzes-50', title: 'Pattern spotter', description: 'Solve 50 quizzes on the first try.', icon: '🔎', test: (p) => Object.values(p.quizzes).reduce((n, q) => n + q.clean, 0) >= 50 },
	{ id: 'first-study', title: 'Front row seat', description: 'Watch a study to the end.', icon: '🎬', test: (p) => Object.keys(p.studies).length >= 1 },
	{ id: 'first-spar', title: 'Sparring partner', description: 'Finish a sparring game.', icon: '🥊', test: (p) => p.spar.games >= 1 },
	{ id: 'spar-perfect', title: 'Booked up', description: 'Stay in your repertoire until the bot runs out of theory.', icon: '📖', test: (p) => p.spar.perfectGames >= 1 },
	{ id: 'punisher', title: 'The punisher', description: 'Punish 10 opponent blunders while sparring.', icon: '⚔️', test: (p) => p.spar.punished >= 10 }
];
