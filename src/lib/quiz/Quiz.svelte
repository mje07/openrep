<script lang="ts">
	import { untrack } from 'svelte';
	import Board from '#lib/board/Board.svelte';
	import Confetti from '#lib/ui/Confetti.svelte';
	import { play, sfxForSan } from '#lib/board/sound';
	import { legalDests, tryMove, uciToSquares, inCheck, sanToUci } from '#lib/chess/util';
	import { completeQuiz } from '#lib/progress/store.svelte';
	import type { Arrow, CourseMeta, Quiz } from '#lib/types';
	import { QuizRun } from './run';
	import { useFocusMode } from '#lib/ui/focus';

	interface Props {
		course: Pick<CourseMeta, 'slug' | 'accent' | 'title'>;
		quiz: Quiz;
		/** e.g. "Quiz 3 of 12" */
		queueLabel?: string;
		subtitle?: string;
		onnext?: () => void;
		nextLabel?: string;
	}
	let { course, quiz, queueLabel, subtitle, onnext, nextLabel = 'Next quiz' }: Props = $props();

	useFocusMode();
	// The parent keys this component per quiz, so the quiz never changes during its lifetime.
	const q = untrack(() => quiz);
	const run = new QuizRun(q);
	const startedAt = Date.now();
	let fen = $state(q.fen);
	let lastMove: [string, string] | undefined = $state(q.lastMove ? uciToSquares(q.lastMove) : undefined);
	let tick = $state(0); // bump to re-read run state
	let highlights = $state(new Map<string, string>());
	let hintArrows: Arrow[] = $state([]);
	let status: { kind: 'idle' | 'correct' | 'wrong' | 'hint'; text: string } = $state({ kind: 'idle', text: '' });
	let result: { xp: number; clean: boolean; due: Date } | undefined = $state();
	let choiceWhy: { i: number; correct: boolean; why: string }[] = $state([]);
	let board: Board | undefined = $state();
	let typed = $state('');

	const learnerTurn = $derived.by(() => {
		void tick;
		return run.learnerTurn;
	});
	const finished = $derived.by(() => {
		void tick;
		return run.done;
	});
	const dests = $derived(learnerTurn ? legalDests(fen) : new Map<string, string[]>());
	const arrows = $derived(finished ? [...q.arrows, ...q.circles] : hintArrows);
	const isChoice = q.type === 'choice';
	const learnerName = $derived(run.learner === 'white' ? 'White' : 'Black');

	const TYPE_LABEL = { 'find-move': 'Find the move', punish: 'Punish it!', choice: 'Quick question' } as const;

	function setStatus(kind: typeof status.kind, text: string) {
		status = { kind, text };
	}

	async function finish() {
		tick++;
		highlights = new Map();
		hintArrows = [];
		const r = await completeQuiz({ course: course.slug, quiz: quiz.id }, { mistakes: run.mistakes, revealed: run.revealed, ms: Date.now() - startedAt });
		result = { xp: r.xp, clean: r.clean, due: r.due };
		play(r.clean ? 'complete' : 'correct');
	}

	function onUserMove(orig: string, dest: string) {
		if (!run.learnerTurn) return;
		const mv = tryMove(fen, orig, dest);
		if (!mv) return board?.reset();
		const r = run.attempt(mv.uci, mv.san);
		tick++;
		if (r.kind === 'correct') {
			fen = mv.fen;
			lastMove = [orig, dest];
			play(sfxForSan(mv.san));
			highlights = new Map([[dest, 'right']]);
			hintArrows = [];
			if (r.done) {
				setStatus('correct', run.mistakes === 0 && !run.revealed ? 'Correct!' : 'Got there!');
				finish();
			} else {
				setStatus('correct', 'Yes! Keep going…');
				setTimeout(opponentReply, 500);
			}
			return;
		}
		play('wrong');
		board?.shake();
		setTimeout(() => board?.reset(), 10);
		setStatus('wrong', r.feedback);
		const exp = run.next!;
		const [o, d] = uciToSquares(exp.uci);
		if (r.level === 1) highlights = new Map([[o, 'hint-from']]);
		else {
			highlights = new Map([[o, 'hint-from']]);
			hintArrows = [{ orig: o, dest: d, brush: 'blue' }];
		}
	}

	function opponentReply() {
		const m = run.advanceOpponent();
		tick++;
		if (!m) return;
		fen = m.fen;
		lastMove = uciToSquares(m.uci);
		play(sfxForSan(m.san));
		highlights = new Map();
		setStatus('idle', `${m.san}. Your move again.`);
		if (run.done) finish();
	}

	function hint() {
		if (!run.learnerTurn) return;
		const exp = run.next!;
		const [o, d] = uciToSquares(exp.uci);
		if (highlights.get(o) === 'hint-from') return reveal();
		run.mistakes++;
		run.tries = Math.max(run.tries, 1);
		tick++;
		highlights = new Map([[o, 'hint-from']]);
		setStatus('hint', 'Hint: the highlighted piece is the key.');
		void d;
	}

	function reveal() {
		if (!run.learnerTurn) return;
		run.reveal();
		tick++;
		const exp = run.next!;
		const [o, d] = uciToSquares(exp.uci);
		highlights = new Map([[o, 'hint-from']]);
		hintArrows = [{ orig: o, dest: d, brush: 'blue' }];
		setStatus('hint', `The answer is ${exp.san}. Play it to continue.`);
	}

	function choose(i: number) {
		if (run.done || choiceWhy.some((c) => c.i === i)) return;
		const r = run.choose(i);
		tick++;
		choiceWhy = [...choiceWhy, { i, ...r }];
		if (r.correct) {
			setStatus('correct', 'Correct!');
			finish();
		} else {
			play('wrong');
			setStatus('wrong', 'Not this one. Try another.');
		}
	}

	function submitTyped(e: Event) {
		e.preventDefault();
		const uci = sanToUci(fen, typed.trim());
		typed = '';
		if (!uci) return setStatus('wrong', 'That is not a legal move here.');
		const [o, d] = uciToSquares(uci);
		onUserMove(o, d);
	}

	function onKey(e: KeyboardEvent) {
		if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
		if (e.key === 'h' && !isChoice) hint();
		if (isChoice && !run.done && /^[1-4]$/.test(e.key)) choose(Number(e.key) - 1);
		if (finished && result && e.key === 'Enter' && onnext) onnext();
	}

	function relDue(d: Date) {
		const mins = Math.round((d.getTime() - Date.now()) / 60000);
		if (mins < 60) return `${Math.max(1, mins)} min`;
		const h = Math.round(mins / 60);
		if (h < 24) return `${h} h`;
		const days = Math.round(h / 24);
		return days === 1 ? '1 day' : `${days} days`;
	}
</script>

<svelte:window onkeydown={onKey} />

<div class="tl" style="--course-accent: {course.accent}">
	<div class="tl-board">
		<div class="tl-meta">
			<span class="chip grow">{course.title}</span>
			{#if queueLabel}<span class="chip accent">{queueLabel}</span>{/if}
		</div>
		<Board
			bind:this={board}
			{fen}
			orientation={quiz.orientation}
			movableColor={learnerTurn ? run.learner : undefined}
			{dests}
			{lastMove}
			check={inCheck(fen)}
			{arrows}
			{highlights}
			onmove={onUserMove}
			label="Quiz board"
		/>
	</div>

	<section class="tl-panel card" aria-label="Quiz">
		<header class="tl-head">
			<span class="tag" class:warn={quiz.type === 'punish'} class:info={isChoice}>{TYPE_LABEL[quiz.type]}</span>
			<h2>{quiz.prompt}</h2>
			{#if subtitle}<p class="muted small">{subtitle}</p>{/if}
		</header>

		<div class="tl-body">
			{#if !isChoice && !finished}
				<div class="status-box {status.kind}" aria-live="polite">
					{status.text || `${learnerName} to play.`}
				</div>
			{/if}

			{#if isChoice}
				<div class="options" role="list">
					{#each quiz.options as o, i (i)}
						{@const tried = choiceWhy.find((c) => c.i === i)}
						<button
							class="option"
							class:right={tried?.correct || (finished && o.correct)}
							class:wrong={tried && !tried.correct}
							disabled={finished || !!tried}
							onclick={() => choose(i)}
						>
							<span class="key">{i + 1}</span>
							<span class="text">{o.text}</span>
						</button>
						{#if tried && o.why}<p class="why" class:right={tried.correct}>{o.why}</p>{/if}
					{/each}
				</div>
			{/if}

			{#if finished && result}
				<div class="done-card">
					{#if result.clean}<Confetti />{/if}
					<div class="icon">{result.clean ? '🎯' : '👍'}</div>
					<h3>{result.clean ? 'Nailed it!' : 'Solved'}</h3>
					<div class="speech explanation">{quiz.explanation}</div>
					<div class="stat-tiles">
						<div><strong>+{result.xp}</strong><span>XP</span></div>
						<div><strong>{relDue(result.due)}</strong><span>see again</span></div>
					</div>
					{#if onnext}<button class="btn primary lg" onclick={() => onnext?.()}>{nextLabel} →</button>{/if}
				</div>
			{:else if !isChoice}
				<form class="type-move" onsubmit={submitTyped}>
					<label class="sr-only" for="quiz-typed">Type a move</label>
					<input id="quiz-typed" bind:value={typed} placeholder="Type a move (e.g. Nf3)" autocomplete="off" autocapitalize="off" spellcheck="false" disabled={!learnerTurn} />
				</form>
			{/if}
		</div>

		{#if !finished && !isChoice}
			<footer class="tl-actions">
				<button class="btn" onclick={hint} disabled={!learnerTurn}>💡 Hint</button>
				<button class="btn grow" onclick={reveal} disabled={!learnerTurn}>Show answer</button>
			</footer>
		{/if}
	</section>
</div>

<style>
	.small {
		font-size: 0.85rem;
	}
	.options {
		display: grid;
		gap: 8px;
	}
	.option {
		display: flex;
		gap: 12px;
		align-items: center;
		text-align: left;
		padding: 12px 14px;
		border-radius: var(--radius);
		border: 2px solid var(--border);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color 0.15s,
			background 0.15s;
	}
	.option:not(:disabled):hover {
		border-color: var(--course-accent, var(--accent));
	}
	.option:disabled {
		cursor: default;
	}
	.option.right {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.option.wrong {
		border-color: var(--danger);
		background: var(--danger-soft);
		opacity: 0.85;
	}
	.key {
		flex: none;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 8px;
		background: var(--surface-2);
		font-size: 0.8rem;
		font-weight: 800;
	}
	.why {
		font-size: 0.9rem;
		color: var(--danger);
		padding: 0 6px 4px;
	}
	.why.right {
		color: var(--accent-strong);
	}
	.explanation {
		text-align: left;
	}
	.type-move input {
		width: 100%;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		border-radius: 12px;
		padding: 10px 12px;
		font: inherit;
		font-size: 0.9rem;
	}
	.type-move input:disabled {
		opacity: 0.5;
	}
	@media (max-width: 899px) {
		.type-move {
			display: none;
		}
	}
</style>
