<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import Board from '#lib/board/Board.svelte';
	import Confetti from '#lib/ui/Confetti.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { play, sfxForSan } from '#lib/board/sound';
	import { legalDests, tryMove, uciToSquares, inCheck } from '#lib/chess/util';
	import { settings, saveSettings } from '#lib/settings.svelte';
	import { completeStudy } from '#lib/progress/store.svelte';
	import { useFocusMode } from '#lib/ui/focus';
	import type { Arrow, Chapter, Color, CourseMeta, Study } from '#lib/types';
	import { buildTimeline, segmentStarts } from './timeline';
	import { Narrator, speechAvailable, rankedVoices, onVoicesChanged } from './narration';

	interface Props {
		course: Pick<CourseMeta, 'slug' | 'title' | 'accent' | 'side'>;
		chapter: Pick<Chapter, 'id' | 'index' | 'title'> & { study: Study; side?: Color };
		/** links shown on the finish card */
		next?: { label: string; href: string }[];
	}
	let { course, chapter, next = [] }: Props = $props();
	useFocusMode();

	const study = untrack(() => chapter.study);
	const orientation: Color = untrack(() => chapter.side ?? course.side);
	const steps = buildTimeline(study);
	const starts = segmentStarts(steps);

	let index = $state(0);
	let playing = $state(false);
	let awaiting = $state(false); // paused at a [%pause] question
	let tries = $state(0);
	let finished = $state(false);
	let firstFinish = $state(false);
	let highlights = $state(new Map<string, string>());
	let hintArrows: Arrow[] = $state([]);
	let feedback = $state('');
	let board: Board | undefined = $state();
	let showTranscript = $state(false);
	let voices: SpeechSynthesisVoice[] = $state([]);
	let hasSpeech = $state(false);

	const narrator = new Narrator({ voice: () => settings.voice, voiceURI: () => settings.voiceURI, rate: () => settings.studyRate });

	const step = $derived(steps[index]);
	const seg = $derived(study.segments[step.seg]);
	const arrows = $derived(awaiting ? hintArrows : step.arrows);
	const moverColor = $derived(step.nextMove?.color);
	const dests = $derived(awaiting ? legalDests(step.fen) : new Map<string, string[]>());
	const elapsedPct = $derived(steps.length > 1 ? (index / (steps.length - 1)) * 100 : 100);

	onMount(() => {
		hasSpeech = speechAvailable();
		voices = rankedVoices();
		return onVoicesChanged(() => (voices = rankedVoices()));
	});
	onDestroy(() => narrator.cancel());

	/** Show step i (board + caption) without narrating. */
	function show(i: number, sound = true) {
		const prev = index;
		index = Math.max(0, Math.min(steps.length - 1, i));
		awaiting = false;
		tries = 0;
		feedback = '';
		hintArrows = [];
		highlights = new Map();
		const st = steps[index];
		if (sound && st.label && index === prev + 1) play(sfxForSan(st.label.replace(/^\d+\.+/, '')));
	}

	let runId = 0;
	async function run() {
		const my = ++runId;
		playing = true;
		while (playing && my === runId) {
			const st = steps[index];
			const ok = await narrator.speak(st.text);
			if (!ok || !playing || my !== runId) return;
			if (st.pause && st.nextMove) {
				awaiting = true;
				playing = false;
				feedback = '';
				return;
			}
			if (index >= steps.length - 1) {
				playing = false;
				finish();
				return;
			}
			show(index + 1);
		}
	}

	function pause() {
		playing = false;
		runId++;
		narrator.cancel();
	}

	function toggle() {
		if (awaiting) return;
		if (playing) pause();
		else {
			if (finished && index >= steps.length - 1) {
				finished = false;
				show(0, false);
			}
			run();
		}
	}

	function jump(i: number) {
		const wasPlaying = playing;
		pause();
		finished = false;
		show(i, false);
		if (wasPlaying) run();
	}

	function finish() {
		if (finished) return;
		finished = true;
		const r = completeStudy(course.slug, chapter.id);
		firstFinish = r.first;
		play('complete');
	}

	// ---------- "your move" stops ----------
	function onUserMove(orig: string, dest: string) {
		if (!awaiting || !step.nextMove) return;
		const mv = tryMove(step.fen, orig, dest);
		if (!mv) return board?.reset();
		const exp = step.nextMove;
		if (mv.uci === exp.uci || exp.uci.startsWith(mv.uci)) {
			play('correct');
			feedback = tries === 0 ? 'Exactly right!' : 'That’s it!';
			awaiting = false;
			show(index + 1);
			setTimeout(run, 250);
			return;
		}
		tries++;
		play('wrong');
		board?.shake();
		setTimeout(() => board?.reset(), 10);
		const [o, d] = uciToSquares(exp.uci);
		if (tries === 1) {
			feedback = 'Not quite. Have another look.';
			highlights = new Map([[o, 'hint-from']]);
		} else {
			feedback = `The move is ${exp.san}.`;
			highlights = new Map([[o, 'hint-from']]);
			hintArrows = [{ orig: o, dest: d, brush: 'blue' }];
		}
	}

	function revealPause() {
		if (!awaiting) return;
		awaiting = false;
		show(index + 1);
		run();
	}

	function onKey(e: KeyboardEvent) {
		const t = (e.target as HTMLElement)?.tagName;
		if (t === 'INPUT' || t === 'SELECT' || t === 'BUTTON') {
			if (e.key !== ' ' || t !== 'BUTTON') return;
		}
		if (e.key === ' ') {
			e.preventDefault();
			toggle();
		} else if (e.key === 'ArrowRight') jump(index + 1);
		else if (e.key === 'ArrowLeft') jump(index - 1);
	}

	function setRate(r: number) {
		settings.studyRate = r;
		saveSettings();
	}
	function toggleVoice() {
		settings.voice = !settings.voice;
		saveSettings();
		if (!settings.voice) narrator.cancel();
		if (playing) {
			pause();
			run();
		}
	}
</script>

<svelte:window onkeydown={onKey} />

<div class="tl" style="--course-accent: {course.accent}">
	<div class="tl-board">
		<div class="tl-meta">
			<span class="chip grow">{seg.title}</span>
			<span class="chip accent">Study · {study.minutes} min</span>
		</div>
		<Board
			bind:this={board}
			fen={step.fen}
			{orientation}
			movableColor={awaiting ? moverColor : undefined}
			{dests}
			lastMove={step.lastMove}
			check={inCheck(step.fen)}
			{arrows}
			{highlights}
			onmove={onUserMove}
			label="Study board"
		/>
		<div class="scrub">
			<div class="track" aria-hidden="true">
				<div class="fill" style="width: {elapsedPct}%"></div>
				{#each starts as s, i (i)}
					{#if i > 0}<span class="marker" style="left: {(s / (steps.length - 1)) * 100}%"></span>{/if}
				{/each}
			</div>
			<input type="range" min="0" max={steps.length - 1} value={index} oninput={(e) => jump(Number(e.currentTarget.value))} aria-label="Study position" />
		</div>
	</div>

	<section class="tl-panel card" aria-label="Study">
		<header class="tl-head">
			<span class="tag info">Study · Chapter {chapter.index}</span>
			<h2>{study.title}</h2>
			{#if seg.caption}<p class="muted small">{seg.caption}</p>{/if}
		</header>

		<div class="tl-body">
			{#if finished}
				<div class="done-card">
					<Confetti />
					<div class="icon">🎬</div>
					<h3>{firstFinish ? 'Study complete!' : 'Nice rewatch!'}</h3>
					<p class="muted">Now lock it in: learn the lines move by move, then test yourself.</p>
					<div class="stat-tiles">
						<div><strong>+{firstFinish ? 15 : 3}</strong><span>XP</span></div>
						<div><strong>{study.segments.length}</strong><span>{study.segments.length === 1 ? 'part' : 'parts'}</span></div>
					</div>
					<div class="row">
						{#each next as n, i (n.href)}<a class="btn {i === 0 ? 'primary lg' : 'lg'}" href={n.href}>{n.label}</a>{/each}
					</div>
				</div>
			{:else}
				<div class="caption" aria-live="polite">
					{#key index}
						<div class="speech" class:mistake={step.mistake}>
							{#if step.label}<span class="move-tag">{step.label}{#if step.mistake}<span class="blunder">?</span>{/if}</span>{/if}
							<p>{step.text || (step.ply === 0 ? seg.title : '…')}</p>
						</div>
					{/key}
					{#if awaiting}
						<div class="status-box hint pause-q">
							<span><strong>Your move:</strong> {step.pause}</span>
						</div>
						{#if feedback}<p class="fb">{feedback}</p>{/if}
					{/if}
				</div>

				{#if study.segments.length > 1}
					<ol class="parts">
						{#each study.segments as sg, i (i)}
							<li>
								<button class:on={step.seg === i} onclick={() => jump(starts[i])}>
									<span class="n">{i + 1}</span>{sg.title}
								</button>
							</li>
						{/each}
					</ol>
				{/if}

				<details bind:open={showTranscript} class="transcript">
					<summary>Transcript</summary>
					<ol>
						{#each steps as st, i (i)}
							{#if st.text}
								<li><button class:on={i === index} onclick={() => jump(i)}>{#if st.label}<strong>{st.label}</strong> {/if}{st.text}</button></li>
							{/if}
						{/each}
					</ol>
				</details>
			{/if}
		</div>

		<footer class="tl-actions controls">
			<button class="btn icon" onclick={() => jump(index - 1)} disabled={index === 0} aria-label="Previous step">◀</button>
			{#if awaiting}
				<button class="btn grow" onclick={revealPause}>Show me</button>
			{:else}
				<button class="btn primary grow" onclick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
					<Icon name={playing ? 'pause' : 'play'} size={18} />
					{playing ? 'Pause' : finished ? 'Replay' : index === 0 ? 'Play study' : 'Resume'}
				</button>
			{/if}
			<button class="btn icon" onclick={() => jump(index + 1)} disabled={index >= steps.length - 1} aria-label="Next step">▶</button>
			<select class="rate" value={settings.studyRate} onchange={(e) => setRate(Number(e.currentTarget.value))} aria-label="Playback speed">
				{#each [0.75, 1, 1.25, 1.5] as r (r)}<option value={r}>{r}×</option>{/each}
			</select>
			{#if hasSpeech}
				<button class="btn icon" class:off={!settings.voice} onclick={toggleVoice} aria-pressed={settings.voice} aria-label={settings.voice ? 'Turn narration voice off' : 'Turn narration voice on'} title="Narration voice">
					{settings.voice ? '🔊' : '🔇'}
				</button>
			{/if}
		</footer>
		{#if hasSpeech && settings.voice && voices.length > 1}
			<label class="voice-pick">
				<span>Voice</span>
				<select
					value={settings.voiceURI || voices[0]?.voiceURI}
					onchange={(e) => {
						settings.voiceURI = e.currentTarget.value;
						saveSettings();
					}}
				>
					{#each voices.slice(0, 12) as v (v.voiceURI)}<option value={v.voiceURI}>{v.name.replace(/Microsoft |Google /, '')}</option>{/each}
				</select>
			</label>
		{/if}
	</section>
</div>

<style>
	.small {
		font-size: 0.85rem;
	}
	.scrub {
		position: relative;
		height: 22px;
		display: grid;
		align-items: center;
	}
	.track {
		position: absolute;
		inset: 7px 0;
		border-radius: 99px;
		background: var(--surface-3);
		overflow: hidden;
	}
	.fill {
		height: 100%;
		background: var(--course-accent, var(--accent));
		transition: width 0.3s var(--ease);
	}
	.marker {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 3px;
		background: var(--surface);
		transform: translateX(-50%);
	}
	.scrub input {
		position: relative;
		width: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
		height: 22px;
	}
	.caption {
		display: grid;
		gap: 10px;
	}
	.speech p {
		font-size: 1.05rem;
		line-height: 1.5;
	}
	.speech.mistake {
		box-shadow: inset 3px 0 0 var(--danger);
	}
	.move-tag {
		display: inline-block;
		font-weight: 800;
		color: var(--course-accent, var(--accent));
		margin-bottom: 4px;
	}
	.blunder {
		color: var(--danger);
		margin-left: 2px;
	}
	.pause-q {
		min-height: 0;
	}
	.fb {
		font-weight: 650;
		color: var(--muted);
	}
	.parts {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 4px;
	}
	.parts button {
		display: flex;
		gap: 10px;
		align-items: center;
		width: 100%;
		text-align: left;
		background: none;
		border: 0;
		padding: 8px 10px;
		border-radius: 10px;
		font: inherit;
		font-weight: 600;
		color: var(--muted);
		cursor: pointer;
	}
	.parts button:hover {
		background: var(--surface-2);
	}
	.parts button.on {
		background: var(--surface-2);
		color: var(--text);
	}
	.parts .n {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: 8px;
		background: var(--surface-3);
		font-size: 0.8rem;
		font-weight: 800;
		flex: none;
	}
	.parts button.on .n {
		background: var(--course-accent, var(--accent));
		color: #fff;
	}
	.transcript summary {
		cursor: pointer;
		font-weight: 700;
		color: var(--muted);
	}
	.transcript ol {
		list-style: none;
		padding: 0;
		margin: 8px 0 0;
		display: grid;
		gap: 2px;
		max-height: 280px;
		overflow-y: auto;
	}
	.transcript button {
		text-align: left;
		background: none;
		border: 0;
		padding: 6px 8px;
		border-radius: 8px;
		font: inherit;
		font-size: 0.9rem;
		color: var(--text);
		cursor: pointer;
	}
	.transcript button.on {
		background: var(--accent-soft);
	}
	.controls {
		align-items: center;
	}
	.rate {
		font: inherit;
		font-weight: 700;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		border-radius: 10px;
		padding: 8px 6px;
		min-height: 44px;
	}
	.btn.off {
		opacity: 0.6;
	}
	.voice-pick {
		display: flex;
		gap: 8px;
		align-items: center;
		padding: 0 16px 12px;
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--muted);
		background: var(--surface);
	}
	.voice-pick select {
		flex: 1;
		min-width: 0;
		font: inherit;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		border-radius: 8px;
		padding: 4px 6px;
	}
	@media (max-width: 899px) {
		.voice-pick {
			display: none;
		}
	}
</style>
