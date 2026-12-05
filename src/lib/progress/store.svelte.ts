import { browser } from '$app/env';
import { courses, lineKey } from '#lib/content';
import type { LineRef } from '#lib/types';
import { gradeDrill, gradeQuiz } from './grading';
import { levelInfo } from './levels';
import { ACHIEVEMENTS, type AchievementDef } from './achievements';
import { toast } from '#lib/ui/toast.svelte';

/** FSRS card as stored in JSON (dates as ISO strings). */
export type StoredCard = Record<string, unknown> & { dueAt: string; lastReviewAt: string | null; reps: number; scheduledDays: number; state: number };

export interface LineProgress {
	learnedAt?: number;
	card?: StoredCard;
	drills: number;
	perfect: number;
	/** mistakes per ply index (lifetime), used for "trouble spots" */
	mistakes: Record<number, number>;
	lastDrill?: { at: number; mistakes: number; grade: number };
}

export interface QuizProgress {
	card?: StoredCard;
	attempts: number;
	/** solved first try, no hint */
	clean: number;
	lastAt?: number;
	lastClean?: boolean;
}

export interface SparStats {
	games: number;
	/** learner moves played while still in the repertoire */
	bookMoves: number;
	/** of those, how many matched the repertoire */
	bookHits: number;
	/** opponent blunders correctly punished */
	punished: number;
	/** games where the learner stayed in book until the repertoire ran out */
	perfectGames: number;
}

export interface Progress {
	v: 1;
	xp: number;
	lines: Record<string, LineProgress>;
	/** key: course/quizId */
	quizzes: Record<string, QuizProgress>;
	/** key: course/chapterId -> completed at */
	studies: Record<string, number>;
	spar: SparStats;
	/** XP earned per local date (YYYY-MM-DD) */
	days: Record<string, number>;
	achievements: Record<string, number>;
	reviews: number;
	last?: LineRef & { mode: 'learn' | 'drill' };
}

const KEY = 'openrep:progress';
const emptySpar = (): SparStats => ({ games: 0, bookMoves: 0, bookHits: 0, punished: 0, perfectGames: 0 });
const empty = (): Progress => ({ v: 1, xp: 0, lines: {}, quizzes: {}, studies: {}, spar: emptySpar(), days: {}, achievements: {}, reviews: 0 });

/** Fill in any fields missing from saved or imported data (older or hand-edited files). */
function normalize(p: Partial<Progress>): Progress {
	const out = { ...empty(), ...p };
	for (const k of ['lines', 'quizzes', 'studies', 'days', 'achievements'] as const) if (!out[k] || typeof out[k] !== 'object') out[k] = {};
	out.spar = { ...emptySpar(), ...(typeof out.spar === 'object' ? out.spar : {}) };
	for (const [k, q] of Object.entries(out.quizzes)) out.quizzes[k] = { ...q, attempts: q?.attempts ?? 0, clean: q?.clean ?? 0 };
	for (const [k, l] of Object.entries(out.lines)) out.lines[k] = { ...l, drills: l?.drills ?? 0, perfect: l?.perfect ?? 0, mistakes: l?.mistakes ?? {} };
	return out;
}

function load(): Progress {
	if (!browser) return empty();
	try {
		const raw = localStorage.getItem(KEY);
		return raw ? normalize(JSON.parse(raw)) : empty();
	} catch {
		return empty();
	}
}

export const progress: Progress = $state(load());

function save() {
	if (!browser) return;
	try {
		localStorage.setItem(KEY, JSON.stringify(progress));
	} catch {
		/* storage full or unavailable */
	}
}

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function line(ref: LineRef): LineProgress {
	const k = lineKey(ref.course, ref.variation);
	// Re-read after assigning: `??=` returns the plain object, not the reactive proxy that is stored,
	// and writes to the plain object can be hidden by values the UI has already read through the proxy.
	progress.lines[k] ??= { drills: 0, perfect: 0, mistakes: {} };
	return progress.lines[k];
}

export function getLine(ref: LineRef): LineProgress | undefined {
	return progress.lines[lineKey(ref.course, ref.variation)];
}

export function addXp(amount: number) {
	if (amount <= 0) return;
	const before = levelInfo(progress.xp).level;
	progress.xp += amount;
	const d = today();
	progress.days[d] = (progress.days[d] ?? 0) + amount;
	const after = levelInfo(progress.xp).level;
	if (after > before) toast({ kind: 'level', title: `Level ${after}!`, body: 'You levelled up. Keep going!' });
	save();
}

export function setLast(ref: LineRef, mode: 'learn' | 'drill') {
	progress.last = { ...ref, mode };
	save();
}

/** Called when a Learn walkthrough is completed. */
export function completeLearn(ref: LineRef, userMoves: number) {
	const l = line(ref);
	const first = !l.learnedAt;
	if (first) l.learnedAt = Date.now();
	addXp(first ? 10 + userMoves : 3);
	checkAchievements();
	save();
	return { first };
}

// ---------- Spaced repetition (FSRS via ts-fsrs) ----------
type Scheduler = Awaited<ReturnType<typeof import('ts-fsrs').DefaultScheduler>>;
let schedulerPromise: Promise<Scheduler> | undefined;
function scheduler() {
	return (schedulerPromise ??= import('ts-fsrs').then((m) => m.DefaultScheduler()));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function revive(c: StoredCard): any {
	return { ...c, dueAt: new Date(c.dueAt), lastReviewAt: c.lastReviewAt ? new Date(c.lastReviewAt) : null };
}

export interface DrillResult {
	mistakes: number;
	revealed: boolean;
	ms: number;
	userMoves: number;
	mistakesByPly: Record<number, number>;
}

/** Review a stored card (or a new one) with a grade; returns the updated card as JSON-safe data. */
async function reviewCard(stored: StoredCard | undefined, grade: number | ((reps: number) => number)): Promise<{ card: StoredCard; grade: number; wasDue: boolean }> {
	const s = await scheduler();
	const now = new Date();
	const card = stored ? revive(stored) : s.newCard({ now });
	const g = Math.min(4, Math.max(1, Math.round(typeof grade === 'function' ? grade((card as { reps: number }).reps) : grade))) as 1 | 2 | 3 | 4;
	const wasDue = !!stored && new Date(stored.dueAt) <= now;
	const result = s.review({ card, grade: g, now });
	return { card: JSON.parse(JSON.stringify(result.card)), grade: g, wasDue };
}

export async function completeDrill(ref: LineRef, r: DrillResult) {
	const l = line(ref);
	const { card, grade, wasDue } = await reviewCard(l.card, (reps) => gradeDrill({ mistakes: r.mistakes, revealed: r.revealed, userMoves: r.userMoves, ms: r.ms, reps }));
	l.card = card;
	l.drills++;
	if (r.mistakes === 0) l.perfect++;
	l.learnedAt ??= Date.now();
	l.lastDrill = { at: Date.now(), mistakes: r.mistakes, grade };
	for (const [ply, n] of Object.entries(r.mistakesByPly)) l.mistakes[+ply] = (l.mistakes[+ply] ?? 0) + n;
	if (wasDue) progress.reviews++;
	const correct = Math.max(0, r.userMoves - Object.keys(r.mistakesByPly).length);
	const xp = correct * 2 + 5 + (r.mistakes === 0 ? 5 : 0) + (wasDue ? 5 : 0);
	addXp(xp);
	checkAchievements();
	save();
	return { grade, xp, due: new Date(l.card!.dueAt) };
}

// ---------- Quizzes ----------
export interface QuizRef {
	course: string;
	quiz: string;
}
const quizKey = (r: QuizRef) => `${r.course}/${r.quiz}`;

export function getQuiz(r: QuizRef): QuizProgress | undefined {
	return progress.quizzes[quizKey(r)];
}

export async function completeQuiz(ref: QuizRef, r: { mistakes: number; revealed: boolean; ms: number }) {
	const k = quizKey(ref);
	progress.quizzes[k] ??= { attempts: 0, clean: 0 };
	const q = progress.quizzes[k]; // the reactive proxy (see line())
	const { card, grade, wasDue } = await reviewCard(q.card, gradeQuiz(r));
	q.card = card;
	q.attempts++;
	const clean = r.mistakes === 0 && !r.revealed;
	if (clean) q.clean++;
	q.lastAt = Date.now();
	q.lastClean = clean;
	if (wasDue) progress.reviews++;
	const xp = (clean ? 6 : r.revealed ? 1 : 3) + (wasDue ? 3 : 0);
	addXp(xp);
	checkAchievements();
	save();
	return { grade, xp, clean, due: new Date(card.dueAt) };
}

export function allQuizRefs(courseSlug?: string): QuizRef[] {
	return courses.filter((c) => !courseSlug || c.slug === courseSlug).flatMap((c) => (c.quizIds ?? []).map((quiz) => ({ course: c.slug, quiz })));
}

export function dueQuizzes(courseSlug?: string): QuizRef[] {
	const now = Date.now();
	return allQuizRefs(courseSlug)
		.filter((r) => {
			const c = getQuiz(r)?.card;
			return !!c && new Date(c.dueAt).getTime() <= now;
		})
		.sort((a, b) => ((getQuiz(a)?.card?.dueAt ?? '') < (getQuiz(b)?.card?.dueAt ?? '') ? -1 : 1));
}

export function attemptedQuizzes(courseSlug?: string): QuizRef[] {
	return allQuizRefs(courseSlug).filter((r) => !!getQuiz(r));
}

// ---------- Studies ----------
export function studyDone(course: string, chapter: string): boolean {
	return !!progress.studies[`${course}/${chapter}`];
}

export function completeStudy(course: string, chapter: string) {
	const k = `${course}/${chapter}`;
	const first = !progress.studies[k];
	progress.studies[k] = Date.now();
	addXp(first ? 15 : 3);
	checkAchievements();
	save();
	return { first };
}

// ---------- Sparring ----------
export interface SparResult {
	bookMoves: number;
	bookHits: number;
	punished: number;
	/** stayed in book until the repertoire ran out */
	perfect: boolean;
	covered: LineRef[];
	deviations: { ref: LineRef; ply: number }[];
}

export async function completeSpar(r: SparResult) {
	progress.spar.games++;
	progress.spar.bookMoves += r.bookMoves;
	progress.spar.bookHits += r.bookHits;
	progress.spar.punished += r.punished;
	if (r.perfect) progress.spar.perfectGames++;
	for (const d of r.deviations) {
		const l = line(d.ref);
		l.mistakes[d.ply] = (l.mistakes[d.ply] ?? 0) + 1;
	}
	// A line played flawlessly from memory counts as a light review when it is due.
	let reviewed = 0;
	const now = Date.now();
	for (const ref of r.covered) {
		const l = getLine(ref);
		if (!l?.card || new Date(l.card.dueAt).getTime() > now) continue;
		if (r.deviations.some((d) => d.ref.course === ref.course && d.ref.variation === ref.variation)) continue;
		const res = await reviewCard(l.card, 3);
		l.card = res.card;
		progress.reviews++;
		reviewed++;
	}
	const xp = 5 + r.bookHits * 2 + r.punished * 5 + (r.perfect ? 10 : 0) + reviewed * 3;
	addXp(xp);
	checkAchievements();
	save();
	return { xp, reviewed };
}

// ---------- Derived queries ----------
export type LineStatus = 'new' | 'learned' | 'learning' | 'mastered';

export function lineStatus(ref: LineRef): LineStatus {
	const l = getLine(ref);
	if (!l?.learnedAt && !l?.card) return 'new';
	if (!l.card) return 'learned';
	return l.card.scheduledDays >= 21 ? 'mastered' : 'learning';
}

export function isDue(ref: LineRef, now = Date.now()): boolean {
	const l = getLine(ref);
	if (!l) return false;
	if (!l.card) return !!l.learnedAt; // learned but never drilled: drill it
	return new Date(l.card.dueAt).getTime() <= now;
}

export function allLineRefs(courseSlug?: string): LineRef[] {
	return courses.filter((c) => !courseSlug || c.slug === courseSlug).flatMap((c) => c.variationIds.map((v) => ({ course: c.slug, variation: v })));
}

export function dueLines(courseSlug?: string): LineRef[] {
	const now = Date.now();
	return allLineRefs(courseSlug)
		.filter((r) => isDue(r, now))
		.sort((a, b) => {
			const da = getLine(a)?.card?.dueAt ?? '';
			const db = getLine(b)?.card?.dueAt ?? '';
			return da < db ? -1 : 1;
		});
}

export function learnedLines(courseSlug?: string): LineRef[] {
	return allLineRefs(courseSlug).filter((r) => lineStatus(r) !== 'new');
}

export function courseStats(slug: string) {
	const refs = allLineRefs(slug);
	let learned = 0,
		mastered = 0,
		due = 0;
	const now = Date.now();
	for (const r of refs) {
		const s = lineStatus(r);
		if (s !== 'new') learned++;
		if (s === 'mastered') mastered++;
		if (isDue(r, now)) due++;
	}
	return { total: refs.length, learned, mastered, due, pct: refs.length ? learned / refs.length : 0 };
}

export function streak(): number {
	const d = new Date();
	let n = 0;
	// today counts if active; otherwise start from yesterday so the streak isn't "lost" until a full day passes
	if (!progress.days[today(d)]) d.setDate(d.getDate() - 1);
	while (progress.days[today(d)]) {
		n++;
		d.setDate(d.getDate() - 1);
	}
	return n;
}

export function nextUp(courseSlug: string): string | undefined {
	return allLineRefs(courseSlug).find((r) => lineStatus(r) === 'new')?.variation;
}

// ---------- Achievements ----------
export function checkAchievements() {
	const unlocked: AchievementDef[] = [];
	for (const a of ACHIEVEMENTS) {
		if (progress.achievements[a.id]) continue;
		if (a.test(progress, { streak: streak(), courseStats })) {
			progress.achievements[a.id] = Date.now();
			unlocked.push(a);
		}
	}
	for (const a of unlocked) toast({ kind: 'achievement', title: a.title, body: a.description, icon: a.icon });
	if (unlocked.length) save();
}

// ---------- Import / export ----------
export function exportProgress(): string {
	return JSON.stringify({ app: 'openrep', exportedAt: new Date().toISOString(), progress }, null, 1);
}

export function importProgress(json: string) {
	const data = JSON.parse(json);
	const p = data.progress ?? data;
	if (p.v !== 1 || typeof p.lines !== 'object') throw new Error('This file is not an OpenRep progress export.');
	Object.assign(progress, normalize(p));
	save();
}

export function resetProgress() {
	Object.assign(progress, empty());
	save();
}
