import { browser } from '$app/env';
import { courses, lineKey } from '#lib/content';
import type { LineRef } from '#lib/types';
import { gradeDrill } from './grading';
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

export interface Progress {
	v: 1;
	xp: number;
	lines: Record<string, LineProgress>;
	/** XP earned per local date (YYYY-MM-DD) */
	days: Record<string, number>;
	achievements: Record<string, number>;
	reviews: number;
	last?: LineRef & { mode: 'learn' | 'drill' };
}

const KEY = 'openrep:progress';
const empty = (): Progress => ({ v: 1, xp: 0, lines: {}, days: {}, achievements: {}, reviews: 0 });

/** Fill in any fields missing from saved or imported data (older or hand-edited files). */
function normalize(p: Partial<Progress>): Progress {
	const out = { ...empty(), ...p };
	for (const k of ['lines', 'days', 'achievements'] as const) if (!out[k] || typeof out[k] !== 'object') out[k] = {};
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
	return (progress.lines[k] ??= { drills: 0, perfect: 0, mistakes: {} });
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

export async function completeDrill(ref: LineRef, r: DrillResult) {
	const s = await scheduler();
	const l = line(ref);
	const now = new Date();
	const card = l.card ? revive(l.card) : s.newCard({ now });
	const grade = gradeDrill({ mistakes: r.mistakes, revealed: r.revealed, userMoves: r.userMoves, ms: r.ms, reps: (card as { reps: number }).reps });
	const wasDue = !!l.card && new Date(l.card.dueAt) <= now;
	const result = s.review({ card, grade, now });
	l.card = JSON.parse(JSON.stringify(result.card));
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
