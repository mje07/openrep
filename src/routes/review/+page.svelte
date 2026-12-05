<script lang="ts">
	import { onMount } from 'svelte';
	import { href } from '#lib/paths';
	import { courses, courseSummary, loadCourse, findVariation, findQuiz } from '#lib/content';
	import { dueLines, learnedLines, dueQuizzes, allQuizRefs, progress, type QuizRef } from '#lib/progress/store.svelte';
	import Trainer from '#lib/trainer/Trainer.svelte';
	import Quiz from '#lib/quiz/Quiz.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { Course, LineRef } from '#lib/types';

	type Mode = 'due' | 'shuffle' | 'quiz';
	type Item = { kind: 'line'; ref: LineRef } | { kind: 'quiz'; ref: QuizRef };
	let mode: Mode = $state('due');
	let courseFilter = $state('');
	let queue: Item[] = $state([]);
	let index = $state(0);
	let loaded: Record<string, Course> = $state({});
	let started = $state(false);
	let ready = $state(false);
	let xpAtStart = $state(0);

	onMount(() => {
		const q = new URLSearchParams(location.search);
		const m = q.get('mode');
		mode = m === 'shuffle' || m === 'quiz' ? m : 'due';
		courseFilter = q.get('course') ?? '';
		ready = true;
	});

	const filter = $derived(courseFilter || undefined);
	const dueLineCount = $derived(ready ? dueLines(filter).length : 0);
	const dueQuizCount = $derived(ready ? dueQuizzes(filter).length : 0);
	const dueCount = $derived(dueLineCount + dueQuizCount);
	const learnedCount = $derived(ready ? learnedLines(filter).length : 0);
	/** Quiz Shuffle pool: every quiz in courses you have started (or the filtered course). */
	const quizPool = $derived.by(() => {
		if (!ready) return [] as QuizRef[];
		if (filter) return allQuizRefs(filter);
		const started = new Set([...learnedLines().map((r) => r.course), ...Object.keys(progress.quizzes).map((k) => k.split('/')[0])]);
		return allQuizRefs().filter((r) => started.has(r.course));
	});

	/** Spread quizzes between lines so a due session alternates instead of clumping. */
	function interleave(lines: Item[], quizzes: Item[]): Item[] {
		const out: Item[] = [];
		const step = lines.length && quizzes.length ? Math.max(1, Math.round(lines.length / quizzes.length)) : 1;
		let q = 0;
		lines.forEach((l, i) => {
			out.push(l);
			if ((i + 1) % step === 0 && q < quizzes.length) out.push(quizzes[q++]);
		});
		return [...out, ...quizzes.slice(q)];
	}

	function shuffle<T>(a: T[]): T[] {
		const b = [...a];
		for (let i = b.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[b[i], b[j]] = [b[j], b[i]];
		}
		return b;
	}

	async function start(m: Mode = mode) {
		mode = m;
		const asLines = (refs: LineRef[]): Item[] => refs.map((ref) => ({ kind: 'line', ref }));
		const asQuizzes = (refs: QuizRef[]): Item[] => refs.map((ref) => ({ kind: 'quiz', ref }));
		const list =
			m === 'due'
				? interleave(asLines(dueLines(filter).slice(0, 30)), asQuizzes(dueQuizzes(filter).slice(0, 20)))
				: m === 'shuffle'
					? asLines(shuffle(learnedLines(filter)).slice(0, 15))
					: asQuizzes(shuffle(quizPool).slice(0, 12));
		if (!list.length) return;
		const slugs = [...new Set(list.map((r) => r.ref.course))];
		for (const s of slugs) if (!loaded[s]) loaded[s] = (await loadCourse(s))!;
		queue = list;
		index = 0;
		xpAtStart = progress.xp;
		started = true;
		const u = new URL(location.href);
		u.searchParams.set('mode', m);
		if (courseFilter) u.searchParams.set('course', courseFilter);
		else u.searchParams.delete('course');
		history.replaceState(history.state, '', u);
	}

	const current = $derived(started && index < queue.length ? queue[index] : undefined);
	const currentCourse = $derived(current ? loaded[current.ref.course] : undefined);
	const found = $derived(current?.kind === 'line' && currentCourse ? findVariation(currentCourse, current.ref.variation) : undefined);
	const foundQuiz = $derived(current?.kind === 'quiz' && currentCourse ? findQuiz(currentCourse, current.ref.quiz) : undefined);
	const sessionDone = $derived(started && index >= queue.length);
	const label = $derived(`${mode === 'due' ? 'Review' : mode === 'quiz' ? 'Quiz' : 'Shuffle'} ${index + 1} / ${queue.length}`);
	const nextLabel = $derived(index + 1 < queue.length ? 'Next' : 'Finish');
	const itemCount = (kind: Item['kind']) => queue.filter((i) => i.kind === kind).length;
</script>

<svelte:head><title>Review · OpenRep</title></svelte:head>

<div class="page" class:session={started && !sessionDone}>
	{#if !started}
		<header class="head">
			<h1>Review</h1>
			<p class="muted">Spaced repetition schedules every line you've learned. Drill what's due, or shuffle everything for extra practice.</p>
		</header>

		<label class="filter">
			<span>Course</span>
			<select bind:value={courseFilter}>
				<option value="">All courses</option>
				{#each courses as c (c.slug)}<option value={c.slug}>{c.title}</option>{/each}
			</select>
		</label>

		<div class="modes">
			<button class="mode card" class:hot={dueCount > 0} onclick={() => start('due')} disabled={dueCount === 0}>
				<span class="mode-icon"><Icon name="repeat" size={28} /></span>
				<span class="mode-text">
					<strong>Due reviews</strong>
					<span class="muted"
						>{dueCount > 0
							? `${[dueLineCount && `${dueLineCount} ${dueLineCount === 1 ? 'line' : 'lines'}`, dueQuizCount && `${dueQuizCount} ${dueQuizCount === 1 ? 'quiz' : 'quizzes'}`].filter(Boolean).join(' and ')} ready. The best use of your time.`
							: 'Nothing due right now. Nice work!'}</span
					>
				</span>
				<span class="count">{dueCount}</span>
			</button>
			<button class="mode card" onclick={() => start('shuffle')} disabled={learnedCount === 0}>
				<span class="mode-icon alt"><Icon name="shuffle" size={28} /></span>
				<span class="mode-text">
					<strong>Drill Shuffle</strong>
					<span class="muted">{learnedCount > 0 ? `Random lines from the ${learnedCount} you've learned.` : 'Learn a line first to unlock shuffle drills.'}</span>
				</span>
				<span class="count">{learnedCount}</span>
			</button>
			<button class="mode card" onclick={() => start('quiz')} disabled={quizPool.length === 0}>
				<span class="mode-icon quiz"><Icon name="target" size={28} /></span>
				<span class="mode-text">
					<strong>Quiz Shuffle</strong>
					<span class="muted">{quizPool.length > 0 ? `Find-the-move, punish-it and plan questions from your courses.` : 'Start a course to unlock its quizzes.'}</span>
				</span>
				<span class="count">{quizPool.length}</span>
			</button>
		</div>

		{#if ready && learnedCount === 0}
			<div class="empty card">
				<p>You haven't learned any lines yet.</p>
				<a class="btn primary" href={href('/courses')}>Browse courses</a>
			</div>
		{/if}
	{:else if sessionDone}
		<div class="summary card">
			<div class="big-emoji">🏁</div>
			<h1>Session complete!</h1>
			<p class="muted">
				You completed {[itemCount('line') && `${itemCount('line')} ${itemCount('line') === 1 ? 'line' : 'lines'}`, itemCount('quiz') && `${itemCount('quiz')} ${itemCount('quiz') === 1 ? 'quiz' : 'quizzes'}`]
					.filter(Boolean)
					.join(' and ')} and earned <strong>{progress.xp - xpAtStart} XP</strong>.
			</p>
			<div class="row">
				{#if mode === 'quiz'}
					<button class="btn primary lg" onclick={() => start('quiz')}><Icon name="target" size={18} /> More quizzes</button>
				{:else}
					<button class="btn primary lg" onclick={() => start('shuffle')}><Icon name="shuffle" size={18} /> Shuffle again</button>
				{/if}
				<a class="btn lg" href={href('/')}>Home</a>
			</div>
		</div>
	{:else if currentCourse && (found || foundQuiz)}
		<nav class="crumbs">
			<button class="btn ghost" onclick={() => (started = false)}><Icon name="back" size={18} /> End session</button>
			<span class="chip">{courseSummary(currentCourse.slug)?.title}</span>
		</nav>
		{#key `${index}:${currentCourse.slug}`}
			{#if found}
				<Trainer course={currentCourse} chapter={found.chapter} variation={found.variation} mode="drill" queueLabel={label} onnext={() => index++} {nextLabel} />
			{:else if foundQuiz}
				<Quiz
					course={currentCourse}
					quiz={foundQuiz.quiz}
					queueLabel={label}
					subtitle={`Chapter ${foundQuiz.chapter.index}: ${foundQuiz.chapter.title}`}
					onnext={() => index++}
					{nextLabel}
				/>
			{/if}
		{/key}
	{/if}
</div>

<style>
	.session {
		max-width: 1440px;
		padding-top: clamp(10px, 2vw, 24px);
	}
	.head {
		display: grid;
		gap: 6px;
		margin-bottom: 20px;
		max-width: 70ch;
	}
	.filter {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		font-weight: 700;
		margin-bottom: 18px;
	}
	select {
		font: inherit;
		padding: 8px 14px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		min-height: 44px;
	}
	.modes {
		display: grid;
		gap: 14px;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
	}
	.mode {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 20px;
		text-align: left;
		cursor: pointer;
		transition: transform 0.2s var(--ease);
	}
	.mode:hover:not(:disabled) {
		transform: translateY(-2px);
	}
	.mode:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
	.mode.hot {
		border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
		background: linear-gradient(160deg, var(--accent-soft), var(--surface) 70%);
	}
	.mode-icon {
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		border-radius: 16px;
		background: var(--accent);
		color: #fff;
		flex: none;
	}
	.mode-icon.alt {
		background: var(--info);
	}
	.mode-icon.quiz {
		background: var(--warn);
	}
	.mode-text {
		flex: 1;
		display: grid;
		gap: 2px;
	}
	.mode-text strong {
		font-size: 1.1rem;
	}
	.count {
		font-size: 1.8rem;
		font-weight: 850;
	}
	.empty {
		margin-top: 20px;
		padding: 24px;
		display: grid;
		gap: 12px;
		justify-items: start;
	}
	.summary {
		max-width: 560px;
		margin: 40px auto;
		padding: 36px 28px;
		text-align: center;
		display: grid;
		gap: 12px;
		justify-items: center;
	}
	.big-emoji {
		font-size: 3.5rem;
	}
	.row {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
		justify-content: center;
		margin-top: 8px;
	}
	.crumbs {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 12px;
		gap: 12px;
	}
</style>
