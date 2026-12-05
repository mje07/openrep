<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { Chess } from 'chess.js';
	import Board from '#lib/board/Board.svelte';
	import { play, sfxForSan } from '#lib/board/sound';
	import { legalDests, tryMove, uciToSquares, START_FEN, turnOf } from '#lib/chess/util';
	import { courses, loadCourse, allVariations } from '#lib/content';
	import type { Engine as EngineT } from '#lib/engine/engine';
	import type { Color, Variation } from '#lib/types';
	import Icon from '#lib/ui/Icon.svelte';

	const LEVELS = [
		{ skill: 0, time: 80, label: 'Beginner' },
		{ skill: 3, time: 120, label: 'Casual' },
		{ skill: 6, time: 200, label: 'Club' },
		{ skill: 10, time: 300, label: 'Strong club' },
		{ skill: 15, time: 500, label: 'Expert' },
		{ skill: 20, time: 900, label: 'Maximum' }
	];

	let startFen = $state(START_FEN);
	let color: Color = $state('white');
	let level = $state(2);
	let history: { fen: string; san: string; uci: string }[] = $state([]);
	let thinking = $state(false);
	let showEval = $state(false);
	let evalCp: number | undefined = $state();
	let evalMate: number | undefined = $state();
	let status = $state('');
	let engine: EngineT | undefined;
	let board: Board | undefined = $state();
	let engineError = $state(false);
	let source = $state('start');
	let lineOptions: { label: string; value: string; fen: string; side: Color }[] = $state([]);

	const fen = $derived(history.length ? history[history.length - 1].fen : startFen);
	const lastMove = $derived(history.length ? uciToSquares(history[history.length - 1].uci) : undefined);
	const gameOver = $derived.by(() => {
		const c = new Chess(fen);
		if (c.isCheckmate()) return turnOf(fen) === color ? 'Checkmate. The engine wins.' : 'Checkmate. You win! 🎉';
		if (c.isStalemate()) return 'Stalemate: draw.';
		if (c.isDraw()) return 'Draw.';
		return '';
	});
	const myTurn = $derived(!gameOver && !thinking && turnOf(fen) === color);
	const dests = $derived(myTurn ? legalDests(fen) : new Map());
	const check = $derived(new Chess(fen).inCheck());

	onMount(async () => {
		const q = new URLSearchParams(location.search);
		if (q.get('fen')) {
			try {
				new Chess(q.get('fen')!);
				startFen = q.get('fen')!;
				source = 'custom';
			} catch {
				/* ignore bad fen */
			}
		}
		if (q.get('color') === 'black') color = 'black';
		// line endpoints for the "start from" picker
		const opts: typeof lineOptions = [];
		for (const c of courses) {
			const course = await loadCourse(c.slug);
			if (!course) continue;
			for (const v of allVariations(course) as Variation[]) {
				opts.push({ label: `${c.title}: ${v.title}`, value: `${c.slug}/${v.id}`, fen: v.moves[v.moves.length - 1].fen, side: c.side });
			}
		}
		lineOptions = opts;
		try {
			const { Engine } = await import('#lib/engine/engine');
			engine = new Engine();
		} catch {
			engineError = true;
		}
		maybeEngineMove();
	});
	onDestroy(() => engine?.destroy());

	function pickSource() {
		if (source === 'start') startFen = START_FEN;
		else if (source !== 'custom') {
			const o = lineOptions.find((x) => x.value === source);
			if (o) {
				startFen = o.fen;
				color = o.side;
			}
		}
		newGame();
	}

	function newGame() {
		history = [];
		status = '';
		evalCp = evalMate = undefined;
		maybeEngineMove();
	}

	async function maybeEngineMove() {
		if (!engine || gameOver || turnOf(fen) === color) return;
		thinking = true;
		const lv = LEVELS[level];
		const before = fen;
		const uci = await engine.bestMove(fen, { skill: lv.skill, movetime: lv.time });
		thinking = false;
		if (!uci || fen !== before) return;
		const mv = tryMove(fen, uci.slice(0, 2), uci.slice(2, 4), uci[4]);
		if (mv) {
			history.push({ fen: mv.fen, san: mv.san, uci: mv.uci });
			play(sfxForSan(mv.san));
			updateEval();
		}
	}

	async function updateEval() {
		if (!showEval || !engine || thinking) return;
		const f = fen;
		const r = await engine.evaluate(f, 12);
		if (f !== fen) return;
		evalCp = r.cp;
		evalMate = r.mate;
	}

	function onMove(orig: string, dest: string) {
		const mv = tryMove(fen, orig, dest);
		if (!mv) return board?.reset();
		history.push({ fen: mv.fen, san: mv.san, uci: mv.uci });
		play(sfxForSan(mv.san));
		setTimeout(maybeEngineMove, 150);
	}

	function undo() {
		if (thinking) return;
		// take back to the last position where it's the player's turn
		history.pop();
		if (history.length && turnOf(fen) !== color) history.pop();
		if (!history.length && turnOf(startFen) !== color) maybeEngineMove();
	}

	function flip() {
		color = color === 'white' ? 'black' : 'white';
		maybeEngineMove();
	}

	const evalPct = $derived.by(() => {
		if (evalMate !== undefined) return evalMate > 0 ? 100 : 0;
		if (evalCp === undefined) return 50;
		return 50 + 50 * (2 / (1 + Math.exp(-0.004 * evalCp)) - 1);
	});
	const evalText = $derived(evalMate !== undefined ? `M${Math.abs(evalMate)}` : evalCp !== undefined ? (evalCp > 0 ? '+' : '') + (evalCp / 100).toFixed(1) : '…');
	const pgnMoves = $derived.by(() => {
		const blackFirst = turnOf(startFen) === 'black';
		return history.map((h, i) => {
			const abs = i + (blackFirst ? 1 : 0);
			return { num: abs % 2 === 0 ? `${Math.floor(abs / 2) + 1}.` : i === 0 ? `${Math.floor(abs / 2) + 1}…` : '', san: h.san };
		});
	});
	$effect(() => {
		if (showEval) updateEval();
	});
</script>

<svelte:head><title>Practice vs Stockfish · OpenRep</title></svelte:head>

<div class="page practice">
	<header class="head">
		<h1>Practice</h1>
		<p class="muted">Play out your openings against Stockfish 19 running right in your browser.</p>
	</header>

	<div class="layout">
		<div class="board-area">
			{#if showEval}
				<div class="evalbar" class:flip={color === 'black'} aria-label="Evaluation {evalText}">
					<div class="white-fill" style="height:{evalPct}%"></div>
					<span>{evalText}</span>
				</div>
			{/if}
			<div class="board-box">
				<Board bind:this={board} {fen} orientation={color} movableColor={myTurn ? color : undefined} {dests} {lastMove} {check} onmove={onMove} label="Practice board" />
			</div>
		</div>

		<aside class="panel card">
			<div class="status" aria-live="polite">
				{#if engineError}
					<p class="err">The engine failed to load in this browser.</p>
				{:else if gameOver}
					<p><strong>{gameOver}</strong></p>
				{:else if thinking}
					<p class="muted"><span class="spinner"></span> Stockfish is thinking…</p>
				{:else}
					<p>{myTurn ? 'Your move' : 'Waiting…'}</p>
				{/if}
			</div>

			<label class="field">
				<span>Start from</span>
				<select bind:value={source} onchange={pickSource}>
					<option value="start">Starting position</option>
					{#if source === 'custom'}<option value="custom">Custom position (from link)</option>{/if}
					{#each lineOptions as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
				</select>
			</label>

			<label class="field">
				<span>Strength: <strong>{LEVELS[level].label}</strong></span>
				<input type="range" min="0" max={LEVELS.length - 1} step="1" bind:value={level} />
			</label>

			<label class="toggle"><input type="checkbox" bind:checked={showEval} /> Show evaluation bar</label>

			<div class="moves">
				{#if pgnMoves.length === 0}<span class="muted">No moves yet.</span>{/if}
				{#each pgnMoves as m, i (i)}
					{#if m.num}<span class="num">{m.num}</span>{/if}<span class="san" class:last={i === pgnMoves.length - 1}>{m.san}</span>
				{/each}
			</div>

			<div class="actions">
				<button class="btn" onclick={undo} disabled={!history.length || thinking}>↶ Undo</button>
				<button class="btn" onclick={flip}>⇅ Switch sides</button>
				<button class="btn primary" onclick={newGame}><Icon name="play" size={16} /> New game</button>
			</div>
		</aside>
	</div>
</div>

<style>
	.practice {
		max-width: 1440px;
	}
	.head {
		display: grid;
		gap: 6px;
		margin-bottom: 18px;
	}
	.layout {
		display: grid;
		gap: 20px;
		align-items: start;
	}
	.board-area {
		display: flex;
		gap: 10px;
		width: 100%;
		max-width: min(100%, calc(100dvh - 200px), 720px);
		min-width: 280px;
		margin-inline: auto;
	}
	.board-box {
		flex: 1;
		min-width: 0;
	}
	.evalbar {
		position: relative;
		width: 22px;
		flex: none;
		border-radius: 8px;
		overflow: hidden;
		background: #3a3632;
		display: flex;
		flex-direction: column-reverse;
	}
	.evalbar.flip {
		flex-direction: column;
	}
	.white-fill {
		background: #f4f1ea;
		transition: height 0.5s var(--ease);
	}
	.evalbar span {
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		text-align: center;
		font-size: 0.6rem;
		font-weight: 800;
		color: #c33;
		transform: translateY(-50%) rotate(-90deg);
		white-space: nowrap;
	}
	.panel {
		padding: 18px;
		display: grid;
		gap: 16px;
	}
	.status {
		padding: 14px;
		background: var(--surface-2);
		border-radius: var(--radius);
		font-weight: 650;
	}
	.err {
		color: var(--danger);
	}
	.field {
		display: grid;
		gap: 6px;
		font-weight: 650;
		font-size: 0.92rem;
	}
	select {
		font: inherit;
		padding: 10px 12px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		min-height: 44px;
		width: 100%;
	}
	input[type='range'] {
		accent-color: var(--accent);
		width: 100%;
	}
	.toggle {
		display: flex;
		align-items: center;
		gap: 10px;
		font-weight: 650;
		font-size: 0.92rem;
	}
	.toggle input {
		accent-color: var(--accent);
		width: 18px;
		height: 18px;
	}
	.moves {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 6px;
		max-height: 180px;
		overflow-y: auto;
		font-variant-numeric: tabular-nums;
		font-weight: 650;
		font-size: 0.92rem;
	}
	.num {
		color: var(--muted);
	}
	.san.last {
		background: var(--accent);
		color: #fff;
		padding: 0 6px;
		border-radius: 6px;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.actions .btn {
		flex: 1;
	}
	.spinner {
		display: inline-block;
		width: 14px;
		height: 14px;
		border: 2px solid var(--muted);
		border-top-color: transparent;
		border-radius: 50%;
		animation: spin 0.7s linear infinite;
		vertical-align: -2px;
		margin-right: 6px;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@media (min-width: 900px) {
		.layout {
			grid-template-columns: minmax(0, 1fr) 360px;
		}
		.board-area {
			margin: 0;
			justify-self: end;
			max-width: min(100%, calc(100dvh - 160px));
		}
		.panel {
			position: sticky;
			top: 20px;
		}
	}
</style>
