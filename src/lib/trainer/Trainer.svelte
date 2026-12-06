<script lang="ts">
	import { untrack, onMount } from 'svelte';
	import Board from '#lib/board/Board.svelte';
	import { play, sfxForSan } from '#lib/board/sound';
	import { legalDests, tryMove, uciToSquares, inCheck, moveNumber, sanToUci } from '#lib/chess/util';
	import { Drill } from './drill';
	import { completeDrill, completeLearn, getLine, setLast } from '#lib/progress/store.svelte';
	import { settings } from '#lib/settings.svelte';
	import type { Arrow, Course, Chapter, Variation, LineMove } from '#lib/types';
	import { href } from '#lib/paths';
	import Confetti from '#lib/ui/Confetti.svelte';
	import Explorer from '#lib/explorer/Explorer.svelte';
	import type { Snippet } from 'svelte';

	interface Props {
		course: Course;
		chapter: Chapter;
		variation: Variation;
		mode: 'learn' | 'drill';
		/** e.g. "3 / 10" in a review session */
		queueLabel?: string;
		onnext?: () => void;
		nextLabel?: string;
		header?: Snippet;
	}
	let { course, chapter, variation, mode, queueLabel, onnext, nextLabel = 'Next line', header }: Props = $props();

	const side = $derived(chapter.side ?? course.side);
	const moves = $derived(variation.moves);
	const lineRef = $derived({ course: course.slug, variation: variation.id });

	// ---------- core state ----------
	let ply = $state(0);
	let drill: Drill | undefined = $state();
	let feedback: { kind: 'idle' | 'correct' | 'wrong' | 'hint' | 'revealed'; text: string } = $state({ kind: 'idle', text: '' });
	let highlights = $state(new Map<string, string>());
	let extraArrows: Arrow[] = $state([]);
	let finished = $state(false);
	let result: { xp: number; mistakes: number; grade?: number; due?: Date; first?: boolean } | undefined = $state();
	let tab: 'lesson' | 'explorer' = $state('lesson');
	let board: Board | undefined = $state();
	let typed = $state('');
	let announce = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	let startedAt = 0;

	const fen = $derived(ply === 0 ? variation.startFen : moves[ply - 1].fen);
	const lastMove = $derived(ply > 0 ? uciToSquares(moves[ply - 1].uci) : undefined);
	const next: LineMove | undefined = $derived(moves[ply]);
	const userTurn = $derived(!finished && !!next && next.color === side);
	const dests = $derived(userTurn ? legalDests(fen) : new Map<string, string[]>());
	const check = $derived(inCheck(fen));
	const opening = $derived.by(() => {
		for (let i = ply - 1; i >= 0; i--) if (moves[i].opening) return moves[i].opening;
		return null;
	});
	/** "Maia: about 1 in 4 players at 1100 play this" from the most frequent rating band. */
	function humanLabel(freq?: Record<string, number>): string | null {
		if (!freq) return null;
		const [band, p] = Object.entries(freq).sort((a, b) => b[1] - a[1])[0] ?? [];
		if (!band || !p || p < 0.02) return null;
		const ratio = p >= 0.5 ? 'about half of' : p >= 0.08 ? `about 1 in ${Math.round(1 / p)}` : `${Math.round(p * 100)}% of`;
		return `Maia: ${ratio} players at ${band} play this`;
	}
	const userMovesDone =$derived(moves.slice(0, ply).filter((m) => m.color === side).length);
	const pct = $derived(finished ? 1 : userMovesDone / Math.max(1, variation.userMoves));

	/** Explanation shown in the lesson panel: the last played move's comment, or the intro. */
	const explanation = $derived.by(() => {
		if (mode === 'drill' && !finished) return null;
		if (ply === 0) return variation.intro?.text ? { move: null, text: variation.intro.text } : null;
		const m = moves[ply - 1];
		return { move: `${moveNumber(variation.startFen, ply - 1)} ${m.san}${m.mistake ? '?' : ''}`, text: m.comment ?? '', mistake: !!m.mistake && m.color !== side, human: humanLabel(m.humanFreq) };
	});

	const arrows: Arrow[] = $derived.by(() => {
		const list: Arrow[] = [];
		if (mode === 'learn') {
			if (ply === 0) list.push(...(variation.intro?.arrows ?? []), ...(variation.intro?.circles ?? []));
			else {
				const m = moves[ply - 1];
				list.push(...(m.arrows ?? []), ...(m.circles ?? []));
			}
			// show the move to play
			if (userTurn && next) {
				const [o, d] = uciToSquares(next.uci);
				list.push({ orig: o, dest: d, brush: 'blue' });
			}
		}
		return [...list, ...extraArrows];
	});

	// Focus mode: on phones the app chrome is hidden while training.
	onMount(() => {
		document.body.dataset.focus = '1';
		return () => {
			delete document.body.dataset.focus;
			clearTimeout(timer);
		};
	});

	// Restart whenever the variation or mode changes.
	$effect(() => {
		variation.id;
		mode;
		untrack(restart);
	});

	function restart() {
		clearTimeout(timer);
		ply = 0;
		finished = false;
		result = undefined;
		feedback = { kind: 'idle', text: '' };
		highlights = new Map();
		extraArrows = [];
		startedAt = Date.now();
		drill = mode === 'drill' ? new Drill(moves, side) : undefined;
		setLast(lineRef, mode);
		// If the opponent moves first (e.g. Black repertoire), auto-play.
		schedule(mode === 'drill' ? 700 : 900);
	}

	/** Auto-play opponent moves when it's their turn. */
	function schedule(delay = mode === 'drill' ? 380 : 750) {
		clearTimeout(timer);
		if (finished || !next || next.color === side) return;
		timer = setTimeout(() => {
			if (!next || next.color === side) return;
			if (drill) drill.advanceOpponent();
			playMoveSound(next);
			ply++;
			afterAdvance();
		}, delay);
	}

	function playMoveSound(m: LineMove) {
		play(sfxForSan(m.san));
		announce = `${m.color === 'white' ? 'White' : 'Black'} played ${m.san}`;
	}

	function afterAdvance() {
		if (ply >= moves.length) return finish();
		schedule();
	}

	async function finish() {
		clearTimeout(timer);
		finished = true;
		extraArrows = [];
		if (mode === 'learn') {
			const r = completeLearn(lineRef, variation.userMoves);
			result = { xp: r.first ? 10 + variation.userMoves : 3, mistakes: 0, first: r.first };
			play('complete');
		} else if (drill) {
			const r = await completeDrill(lineRef, {
				mistakes: drill.mistakes,
				revealed: drill.revealed,
				ms: Date.now() - startedAt,
				userMoves: drill.userMoves,
				mistakesByPly: drill.mistakesByPly
			});
			result = { xp: r.xp, mistakes: drill.mistakes, grade: r.grade, due: r.due };
			play('complete');
			if (settings.autoNext && onnext && drill.mistakes === 0) timer = setTimeout(() => onnext?.(), 1600);
		}
	}

	function setHighlights(entries: [string, string][]) {
		highlights = new Map(entries);
	}

	// ---------- user moves ----------
	function onUserMove(orig: string, dest: string) {
		if (!userTurn || !next) return;
		const mv = tryMove(fen, orig, dest);
		if (!mv) return board?.reset();
		if (mode === 'learn') {
			if (mv.uci === next.uci || mv.uci + 'q' === next.uci || next.uci.startsWith(mv.uci)) {
				playMoveSound(next);
				feedback = { kind: 'correct', text: '' };
				setHighlights([]);
				ply++;
				afterAdvance();
			} else {
				wrongFeedback(orig, dest, `That's not the move in this line. Follow the blue arrow: ${next.san}.`);
			}
			return;
		}
		// drill
		const r = drill!.attempt(mv.uci);
		if (r.kind === 'correct') {
			playMoveSound(next);
			play('correct');
			feedback = { kind: 'correct', text: praise() };
			extraArrows = [];
			setHighlights([[dest, 'right']]);
			ply++;
			afterAdvance();
		} else if (r.kind === 'wrong') {
			if (r.hint === 2 && drill!.revealed) {
				wrongFeedback(orig, dest, `The move is ${r.expected.san}. Play it to continue.`);
				showAnswer(false);
			} else if (r.hint === 2) {
				wrongFeedback(orig, dest, `Still not it. Follow the arrow.`);
				showAnswer(false);
			} else {
				wrongFeedback(orig, dest, `Not quite. Which piece belongs here? Try again.`);
				const [o] = uciToSquares(r.expected.uci);
				setHighlights([[o, 'hint-from']]);
			}
		}
	}

	function wrongFeedback(orig: string, dest: string, text: string) {
		play('wrong');
		board?.shake();
		feedback = { kind: 'wrong', text };
		highlights = new Map([...highlights, [dest, 'wrong']]);
		// snap back
		setTimeout(() => board?.reset(), 10);
		setTimeout(() => {
			const h = new Map(highlights);
			h.delete(dest);
			highlights = h;
		}, 600);
	}

	function hint() {
		if (!userTurn || !next) return;
		if (mode === 'learn') return;
		const [o] = uciToSquares(next.uci);
		if (highlights.get(o) === 'hint-from' || drill!.tries >= 1) return showAnswer(true);
		drill!.mistakesByPly[drill!.ply] = (drill!.mistakesByPly[drill!.ply] ?? 0) + 1;
		drill!.mistakes++;
		drill!.tries = Math.max(drill!.tries, 1);
		setHighlights([[o, 'hint-from']]);
		feedback = { kind: 'hint', text: 'Hint: the highlighted piece moves next.' };
	}

	function showAnswer(count = true) {
		if (!next) return;
		if (count) drill?.reveal();
		const [o, d] = uciToSquares(next.uci);
		extraArrows = [{ orig: o, dest: d, brush: 'blue' }];
		setHighlights([[o, 'hint-from']]);
		if (count) feedback = { kind: 'revealed', text: `The move is ${next.san}. Play it to continue.` };
	}

	const PRAISE = ['Correct!', 'Nice!', 'Exactly.', 'Great move!', 'Spot on.', 'You got it.', 'Yes!'];
	const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];

	// ---------- learn navigation ----------
	function goTo(p: number) {
		if (mode !== 'learn') return;
		clearTimeout(timer);
		ply = Math.max(0, Math.min(moves.length, p));
		feedback = { kind: 'idle', text: '' };
		setHighlights([]);
		if (ply > 0) playMoveSound(moves[ply - 1]);
		if (ply >= moves.length && !finished) finish();
	}
	function stepForward() {
		if (finished) return;
		goTo(ply + 1);
		if (!finished) schedule(); // let the opponent reply
	}

	function submitTyped(e: Event) {
		e.preventDefault();
		const uci = sanToUci(fen, typed.trim());
		typed = '';
		if (!uci) {
			feedback = { kind: 'wrong', text: 'That is not a legal move here.' };
			return;
		}
		const [o, d] = uciToSquares(uci);
		onUserMove(o, d);
	}

	function onKey(e: KeyboardEvent) {
		if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
		if (mode === 'learn') {
			if (e.key === 'ArrowRight') stepForward();
			else if (e.key === 'ArrowLeft') goTo(ply - 1);
			else if (e.key === 'Home') goTo(0);
		} else if (e.key === 'h') hint();
		if (finished && e.key === 'Enter' && onnext) onnext();
	}

	const gradeLabel = (g?: number) => ['', 'Again', 'Hard', 'Good', 'Easy'][g ?? 0];
	function relDue(d?: Date) {
		if (!d) return '';
		const mins = Math.round((d.getTime() - Date.now()) / 60000);
		if (mins < 60) return `${Math.max(1, mins)} min`;
		const h = Math.round(mins / 60);
		if (h < 24) return `${h} h`;
		const days = Math.round(h / 24);
		return days === 1 ? '1 day' : `${days} days`;
	}

	const trouble = $derived.by(() => {
		const lp = getLine(lineRef);
		if (!lp) return [];
		return Object.entries(lp.mistakes)
			.filter(([, n]) => n >= 2)
			.map(([p]) => +p)
			.filter((p) => p < moves.length);
	});
</script>

<svelte:window onkeydown={onKey} />

<div class="trainer" style="--course-accent: {course.accent}">
	<div class="board-col">
		<div class="board-meta">
			{#if opening}<span class="chip opening" title="Opening name">{opening}</span>{:else}<span class="chip">Starting position</span>{/if}
			{#if queueLabel}<span class="chip accent">{queueLabel}</span>{/if}
		</div>
		<Board
			bind:this={board}
			{fen}
			orientation={side}
			movableColor={userTurn ? side : undefined}
			{dests}
			{lastMove}
			{check}
			{arrows}
			{highlights}
			onmove={onUserMove}
			label={`Board for ${variation.title}`}
		/>
		<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(pct * 100)}>
			<div class="bar" style="width: {pct * 100}%"></div>
		</div>
	</div>

	<section class="panel card" aria-label="Lesson panel">
		<header class="panel-head">
			{@render header?.()}
			<div class="titles">
				<span class="mode-tag" class:drill={mode === 'drill'}>{mode === 'learn' ? 'Learn' : 'Drill'}</span>
				<h2>{variation.title}</h2>
				<p class="muted small">Chapter {chapter.index}: {chapter.title}</p>
			</div>
			{#if settings.explorer}
				<div class="tabs" role="tablist">
					<button role="tab" aria-selected={tab === 'lesson'} class:active={tab === 'lesson'} onclick={() => (tab = 'lesson')}>Lesson</button>
					<button role="tab" aria-selected={tab === 'explorer'} class:active={tab === 'explorer'} onclick={() => (tab = 'explorer')}>Explorer</button>
				</div>
			{/if}
		</header>

		<div class="panel-body">
			{#if tab === 'explorer'}
				<Explorer {fen} />
			{:else if finished && result}
				<div class="done">
					<Confetti />
					<div class="done-icon">{result.mistakes === 0 ? '🎉' : '💪'}</div>
					<h3>{mode === 'learn' ? (result.first ? 'Line learned!' : 'Nice refresher!') : result.mistakes === 0 ? 'Perfect drill!' : 'Line complete'}</h3>
					<p class="muted">
						{#if mode === 'learn'}
							Now test yourself: play it from memory in a drill.
						{:else if result.mistakes === 0}
							You played every move without help.
						{:else}
							{result.mistakes} {result.mistakes === 1 ? 'mistake' : 'mistakes'}. Repetition will lock it in.
						{/if}
					</p>
					<div class="stats">
						<div><strong>+{result.xp}</strong><span>XP</span></div>
						{#if mode === 'drill'}
							<div><strong>{gradeLabel(result.grade)}</strong><span>grade</span></div>
							<div><strong>{relDue(result.due)}</strong><span>next review</span></div>
						{:else}
							<div><strong>{variation.userMoves}</strong><span>moves</span></div>
						{/if}
					</div>
					<div class="done-actions">
						{#if mode === 'learn'}
							<a class="btn primary lg" href={href(`/courses/${course.slug}/${variation.id}/drill`)}>Drill this line</a>
						{:else}
							<button class="btn" onclick={restart}>Try again</button>
						{/if}
						{#if onnext}
							<button class="btn {mode === 'drill' ? 'primary lg' : ''}" onclick={() => onnext?.()}>{nextLabel} →</button>
						{/if}
					</div>
					<a class="practice-link" href={href(`/practice?fen=${encodeURIComponent(moves[moves.length - 1].fen)}&color=${side}`)}>
						🤖 Play this position vs Stockfish
					</a>
					<a class="practice-link" href={href(`/spar?course=${course.slug}`)}>🥊 Spar a bot that plays this course</a>
				</div>
			{:else}
				{#if mode === 'drill'}
					<div class="drill-status {feedback.kind}" aria-live="polite">
						{#if feedback.kind === 'idle'}
							<p class="prompt">{userTurn ? `Your move. Play ${side === 'white' ? 'White' : 'Black'}'s move from memory.` : 'Watch your opponent…'}</p>
						{:else}
							<p class="prompt">{feedback.text}</p>
						{/if}
					</div>
				{:else}
					<div class="explain" aria-live="polite">
						{#if explanation}
							{#key ply}
								<div class="bubble" class:blunder={explanation.mistake}>
									{#if explanation.move}<span class="move-tag">{explanation.move}</span>{/if}
									{#if explanation.mistake}<span class="blunder-tag">Opponent mistake: punish it!</span>{/if}
									{#if explanation.human}<span class="human-tag" title="Maia is a neural network trained to predict what players of a given rating play">{explanation.human}</span>{/if}
									<p>{explanation.text || 'Keep going: play the next move.'}</p>
								</div>
							{/key}
						{:else}
							<div class="bubble"><p>{variation.summary ?? 'Follow the arrows and play the moves.'}</p></div>
						{/if}
						{#if feedback.kind === 'wrong'}<p class="warn-line">{feedback.text}</p>{/if}
						{#if userTurn && next}<p class="your-move">Your move: play <strong>{next.san}</strong> (blue arrow).</p>{/if}
					</div>
				{/if}

				<ol class="moves" aria-label="Moves">
					{#each moves as m, i (i)}
						{#if mode === 'learn' || i < ply}
							<li class:white={m.color === 'white'}>
								{#if m.color === 'white' || i === 0}<span class="num">{moveNumber(variation.startFen, i).replace('...', '…')}</span>{/if}
								<button
									class="san"
									class:current={i === ply - 1}
									class:future={i >= ply}
									class:trouble={trouble.includes(i)}
									disabled={mode !== 'learn'}
									onclick={() => goTo(i + 1)}>{m.san}</button
								>
							</li>
						{/if}
					{/each}
					{#if mode === 'drill' && !finished}
						{#each Array(Math.max(0, moves.length - ply)) as _, k (k)}
							<li><span class="san ghost">?</span></li>
						{/each}
					{/if}
				</ol>

				<form class="type-move" onsubmit={submitTyped}>
					<label class="sr-only" for="typed">Type a move</label>
					<input id="typed" bind:value={typed} placeholder="Type a move (e.g. Nf3)" autocomplete="off" autocapitalize="off" spellcheck="false" disabled={!userTurn} />
				</form>
			{/if}
		</div>

		{#if !finished && tab === 'lesson'}
			<footer class="actions">
				{#if mode === 'learn'}
					<button class="btn icon" onclick={() => goTo(0)} aria-label="Back to start" disabled={ply === 0}>⏮</button>
					<button class="btn icon" onclick={() => goTo(ply - 1)} aria-label="Previous move" disabled={ply === 0}>◀</button>
					<button class="btn primary grow" onclick={stepForward}>{userTurn ? 'Show me' : 'Next'} ▶</button>
				{:else}
					<button class="btn" onclick={restart}>↺ Restart</button>
					<button class="btn" onclick={hint} disabled={!userTurn}>💡 Hint</button>
					<button class="btn grow" onclick={() => showAnswer(true)} disabled={!userTurn}>Show answer</button>
				{/if}
			</footer>
		{/if}
	</section>
	<p class="sr-only" aria-live="assertive">{announce}</p>
</div>

<style>
	.trainer {
		display: grid;
		gap: 20px;
		grid-template-columns: 1fr;
		align-items: start;
	}
	.board-col {
		display: grid;
		gap: 10px;
		width: 100%;
		max-width: min(100%, calc(100dvh - 230px));
		min-width: 280px;
		margin-inline: auto;
	}
	.board-meta {
		display: flex;
		gap: 8px;
		height: 26px;
		min-width: 0;
	}
	.board-meta .chip {
		flex: none;
	}
	.board-meta .opening {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.progress {
		height: 8px;
		border-radius: 99px;
		background: var(--surface-3);
		overflow: hidden;
	}
	.bar {
		height: 100%;
		background: var(--course-accent, var(--accent));
		border-radius: inherit;
		transition: width 0.4s var(--ease);
	}

	.panel {
		display: flex;
		flex-direction: column;
		min-height: 0;
		overflow: hidden;
	}
	.panel-head {
		padding: 18px 20px 0;
		display: grid;
		gap: 12px;
	}
	.titles h2 {
		font-size: 1.25rem;
		margin-top: 6px;
	}
	.small {
		font-size: 0.85rem;
	}
	.mode-tag {
		display: inline-block;
		padding: 2px 10px;
		border-radius: 99px;
		background: var(--accent-soft);
		color: var(--accent-strong);
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}
	.mode-tag.drill {
		background: var(--warn-soft);
		color: var(--warn);
	}
	.tabs {
		display: flex;
		gap: 4px;
		border-bottom: 1px solid var(--border);
	}
	.tabs button {
		background: none;
		border: 0;
		padding: 8px 12px;
		font-weight: 700;
		color: var(--muted);
		border-bottom: 3px solid transparent;
		cursor: pointer;
		margin-bottom: -1px;
	}
	.tabs button.active {
		color: var(--text);
		border-color: var(--course-accent, var(--accent));
	}
	.panel-body {
		padding: 16px 20px;
		display: grid;
		gap: 16px;
		align-content: start;
		flex: 1;
		overflow-y: auto;
	}

	.bubble {
		background: var(--surface-2);
		border-radius: var(--radius);
		padding: 14px 16px;
		animation: pop-in 0.25s var(--ease);
		position: relative;
	}
	.bubble p {
		font-size: 1.02rem;
	}
	.move-tag {
		display: inline-block;
		font-weight: 800;
		color: var(--course-accent, var(--accent));
		margin-bottom: 4px;
	}
	.bubble.blunder {
		box-shadow: inset 4px 0 0 var(--danger);
	}
	.human-tag {
		display: inline-block;
		margin-left: 8px;
		padding: 1px 8px;
		border-radius: 99px;
		background: color-mix(in srgb, var(--info) 16%, transparent);
		color: var(--info);
		font-size: 0.75rem;
		font-weight: 800;
	}
	.blunder-tag {
		display: inline-block;
		margin-left: 8px;
		padding: 1px 8px;
		border-radius: 99px;
		background: var(--danger-soft);
		color: var(--danger);
		font-size: 0.75rem;
		font-weight: 800;
	}
	.your-move {
		font-size: 0.92rem;
		color: var(--info);
		font-weight: 600;
	}
	.warn-line {
		color: var(--danger);
		font-weight: 600;
		font-size: 0.92rem;
	}

	.drill-status {
		border-radius: var(--radius);
		padding: 16px;
		background: var(--surface-2);
		min-height: 72px;
		display: flex;
		align-items: center;
		transition: background 0.2s;
	}
	.drill-status .prompt {
		font-weight: 650;
		font-size: 1.02rem;
	}
	.drill-status.correct {
		background: var(--accent-soft);
		color: var(--accent-strong);
	}
	.drill-status.wrong {
		background: var(--danger-soft);
		color: var(--danger);
	}
	.drill-status.hint,
	.drill-status.revealed {
		background: var(--warn-soft);
		color: var(--warn);
	}

	.moves {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 4px 2px;
		font-variant-numeric: tabular-nums;
	}
	.moves li {
		display: inline-flex;
		align-items: center;
		gap: 2px;
	}
	.num {
		color: var(--muted);
		font-size: 0.85rem;
		padding-left: 6px;
	}
	.san {
		border: 0;
		background: none;
		padding: 3px 7px;
		border-radius: 8px;
		font-weight: 650;
		cursor: pointer;
		min-height: 30px;
	}
	.san:disabled {
		cursor: default;
	}
	.san:not(:disabled):hover {
		background: var(--surface-2);
	}
	.san.current {
		background: var(--course-accent, var(--accent));
		color: #fff;
	}
	.san.future {
		color: var(--muted);
		opacity: 0.55;
	}
	.san.trouble:not(.current) {
		box-shadow: inset 0 -2px 0 var(--danger);
	}
	.san.ghost {
		color: var(--muted);
		opacity: 0.5;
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

	.actions {
		display: flex;
		gap: 8px;
		padding: 12px 16px;
		border-top: 1px solid var(--border);
		background: var(--surface);
	}
	.grow {
		flex: 1;
	}

	.done {
		text-align: center;
		display: grid;
		gap: 10px;
		justify-items: center;
		padding: 12px 0;
		position: relative;
		animation: pop-in 0.35s var(--ease);
	}
	.done-icon {
		font-size: 3rem;
		line-height: 1;
	}
	.stats {
		display: flex;
		gap: 10px;
		margin: 8px 0;
	}
	.stats div {
		display: grid;
		background: var(--surface-2);
		border-radius: var(--radius);
		padding: 10px 16px;
		min-width: 84px;
	}
	.stats strong {
		font-size: 1.2rem;
	}
	.stats span {
		font-size: 0.75rem;
		color: var(--muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		font-weight: 700;
	}
	.practice-link {
		margin-top: 6px;
		font-weight: 700;
		font-size: 0.9rem;
		color: var(--muted);
	}
	.practice-link:hover {
		color: var(--text);
	}
	.done-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		justify-content: center;
	}

	/* Phone: sticky action bar within thumb reach */
	@media (max-width: 899px) {
		.trainer {
			gap: 12px;
		}
		.board-col {
			max-width: min(100%, 560px);
		}
		.panel {
			border-radius: var(--radius-l);
		}
		.trainer {
			padding-bottom: 76px;
		}
		.actions {
			position: fixed;
			left: 0;
			right: 0;
			bottom: 0;
			z-index: 40;
			padding: 10px 16px calc(10px + var(--safe-b));
			box-shadow: 0 -6px 20px rgb(0 0 0 / 8%);
		}
		.panel-head {
			padding: 14px 16px 0;
			gap: 8px;
		}
		.panel-body {
			padding: 14px 16px;
			overflow: visible;
		}
		.titles h2 {
			font-size: 1.08rem;
			margin-top: 4px;
		}
		.titles .small {
			display: none;
		}
		.type-move {
			display: none;
		}
	}
	/* Tablet landscape & desktop: side by side */
	@media (min-width: 900px) {
		.trainer {
			grid-template-columns: minmax(0, 1fr) minmax(320px, 400px);
			gap: 24px;
		}
		.board-col {
			max-width: min(100%, calc(100dvh - 140px));
			margin: 0;
			justify-self: end;
		}
		.panel {
			position: sticky;
			top: 20px;
			max-height: calc(100dvh - 40px);
		}
	}
	@media (min-width: 1400px) {
		.trainer {
			grid-template-columns: minmax(0, 1fr) 440px;
		}
	}
</style>
