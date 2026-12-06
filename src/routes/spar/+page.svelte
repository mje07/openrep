<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { Chess } from 'chess.js';
	import Board from '#lib/board/Board.svelte';
	import Confetti from '#lib/ui/Confetti.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { play, sfxForSan } from '#lib/board/sound';
	import { legalDests, tryMove, uciToSquares, START_FEN, turnOf } from '#lib/chess/util';
	import { courses, courseSummary, loadCourse } from '#lib/content';
	import { href } from '#lib/paths';
	import { settings } from '#lib/settings.svelte';
	import { completeSpar } from '#lib/progress/store.svelte';
	import { buildTree, linesThrough, type RepTree, type TreeMove } from '#lib/repertoire/tree';
	import { SparGame } from '#lib/bot/sparring';
	import { LEVELS } from '#lib/engine/levels';
	import { useFocusMode } from '#lib/ui/focus';
	import type { Engine as EngineT } from '#lib/engine/engine';
	import type { Arrow, Color, Course, LineRef } from '#lib/types';

	const BLUNDERS = [
		{ boost: 1, label: 'Rarely', hint: 'The bot mostly plays the main lines.' },
		{ boost: 4, label: 'Sometimes', hint: 'Club-level mix of good moves and classic mistakes.' },
		{ boost: 12, label: 'Often', hint: 'The bot falls for traps on purpose. Great for practising punishments.' }
	];

	// ---------- setup ----------
	let choice = $state(''); // course slug or "rep:white" / "rep:black"
	let level = $state(2);
	let blunders = $state(1);
	let sparSide: Color = $state('white');
	const chosenMixed = $derived(!choice.startsWith('rep:') && !!courseSummary(choice)?.mixed);
	// the punish course is all about blunders: default to seeing lots of them
	$effect(() => {
		if (chosenMixed) blunders = 2;
	});
	/** Maia band closest to the player's rating, for realistic reply frequencies */
	const ratingBand = () => ({ new: '1100', u800: '1100', '800-1400': '1100', '1400-1800': '1500', '1800+': '1900' })[settings.profile?.rating ?? '800-1400'];
	let phase = $state<'setup' | 'play' | 'done'>('setup');
	let loading = $state(false);

	const repChoices = $derived.by(() => {
		const rep = settings.profile?.repertoire ?? [];
		return (['white', 'black'] as Color[])
			.map((side) => ({ side, slugs: rep.filter((s) => courseSummary(s)?.side === side && !courseSummary(s)?.mixed) }))
			.filter((r) => r.slugs.length > 1);
	});

	onMount(() => {
		const q = new URLSearchParams(location.search);
		const c = q.get('course');
		choice = c && courseSummary(c) ? c : settings.profile?.repertoire[0] ?? courses[0].slug;
	});

	// ---------- game ----------
	let tree: RepTree | undefined;
	let game: SparGame | undefined = $state();
	let color: Color = $state('white');
	let history: { fen: string; san: string; uci: string; book: boolean }[] = $state([]);
	let thinking = $state(false);
	let board: Board | undefined = $state();
	let engine: EngineT | undefined;
	let engineError = $state(false);
	let tick = $state(0); // re-read game state
	let deviation: { expected: TreeMove[]; played: string } | undefined = $state();
	let banner: { kind: 'punish' | 'punished' | 'end' | 'info'; text: string } | undefined = $state();
	let hintLevel = $state(0);
	let summary: { xp: number; reviewed: number; accuracy: number; covered: LineRef[]; deviations: LineRef[]; punished: number; perfect: boolean } | undefined = $state();
	let titles = new Map<string, string>();

	useFocusMode();
	onDestroy(() => engine?.destroy());

	const fen = $derived(history.length ? history[history.length - 1].fen : START_FEN);
	const lastMove = $derived(history.length ? uciToSquares(history[history.length - 1].uci) : undefined);
	const chess = $derived(new Chess(fen));
	const gameOver = $derived.by(() => {
		if (chess.isCheckmate()) return turnOf(fen) === color ? 'Checkmate. The bot wins this one.' : 'Checkmate. You win! 🎉';
		if (chess.isStalemate()) return 'Stalemate: draw.';
		if (chess.isDraw()) return 'Draw.';
		return '';
	});
	const inBook = $derived.by(() => {
		void tick;
		return game?.inBook ?? false;
	});
	const bookStat = $derived.by(() => {
		void tick;
		return game && game.bookMoves ? `${game.bookHits}/${game.bookMoves}` : '';
	});
	const myTurn = $derived(phase === 'play' && !gameOver && !thinking && !deviation && turnOf(fen) === color);
	const dests = $derived(myTurn ? legalDests(fen) : new Map<string, string[]>());
	const currentLines = $derived.by(() => {
		void tick;
		if (!tree || !inBook) return [] as string[];
		const refs = linesThrough(tree, fen);
		return [...new Set(refs.map((r) => titles.get(`${r.course}/${r.variation}`) ?? r.variation))].slice(0, 3);
	});
	const hintArrows: Arrow[] = $derived.by(() => {
		void tick;
		if (!tree || !myTurn || !inBook || hintLevel < 2) return [];
		return (game?.tree ? linesThroughBook(fen) : []).map((m) => ({ orig: m.uci.slice(0, 2), dest: m.uci.slice(2, 4), brush: 'blue' as const }));
	});
	const highlights = $derived.by(() => {
		void tick;
		if (!tree || !myTurn || !inBook || hintLevel < 1) return new Map<string, string>();
		return new Map(linesThroughBook(fen).map((m) => [m.uci.slice(0, 2), 'hint-from']));
	});
	const deviationArrows: Arrow[] = $derived(deviation ? deviation.expected.map((m) => ({ orig: m.uci.slice(0, 2), dest: m.uci.slice(2, 4), brush: 'green' as const })) : []);

	function linesThroughBook(f: string): TreeMove[] {
		const node = tree?.nodes.get(f.split(' ').slice(0, 4).join(' '));
		return (node?.moves ?? []).filter((m) => m.color === color);
	}

	async function start() {
		loading = true;
		const slugs = choice.startsWith('rep:') ? (repChoices.find((r) => `rep:${r.side}` === choice)?.slugs ?? []) : [choice];
		const loaded = (await Promise.all(slugs.map((s) => loadCourse(s)))).filter(Boolean) as Course[];
		titles = new Map(loaded.flatMap((c) => c.chapters.flatMap((ch) => ch.variations.map((v) => [`${c.slug}/${v.id}`, v.title] as const))));
		tree = buildTree(loaded, chosenMixed ? sparSide : undefined);
		color = tree.side;
		game = new SparGame(tree, { mistakeBoost: BLUNDERS[blunders].boost, band: ratingBand() });
		history = [];
		deviation = undefined;
		banner = { kind: 'info', text: color === 'white' ? 'You have White. Play your first move!' : 'You have Black. The bot moves first.' };
		summary = undefined;
		hintLevel = 0;
		phase = 'play';
		tick++;
		loading = false;
		if (!engine && !engineError) {
			try {
				const { Engine } = await import('#lib/engine/engine');
				engine = new Engine();
			} catch {
				engineError = true;
			}
		}
		botTurn();
	}

	function push(m: { fen: string; san: string; uci: string }, book: boolean) {
		history.push({ ...m, book });
		play(sfxForSan(m.san));
	}

	async function botTurn() {
		if (phase !== 'play' || gameOver || turnOf(fen) === color || !game) return;
		thinking = true;
		const before = fen;
		const book = game.botBookMove(fen);
		tick++;
		if (book) {
			await new Promise((r) => setTimeout(r, 450));
			if (fen !== before || phase !== 'play') return;
			push(book, true);
			thinking = false;
			if (book.mistake) banner = { kind: 'punish', text: `${book.san}? is a mistake your course prepared you for. Punish it!` };
			if (gameOver) finish();
			return;
		}
		if (!engine) {
			thinking = false;
			if (engineError) banner = { kind: 'info', text: 'The engine failed to load, so the game ends here.' };
			return;
		}
		const lv = LEVELS[level];
		const uci = await engine.bestMove(fen, { skill: lv.skill, movetime: lv.time });
		thinking = false;
		if (!uci || fen !== before || phase !== 'play') return;
		const mv = tryMove(fen, uci.slice(0, 2), uci.slice(2, 4), uci[4]);
		if (mv) push(mv, false);
		if (gameOver) finish();
	}

	function onMove(orig: string, dest: string) {
		if (!myTurn || !game) return;
		const mv = tryMove(fen, orig, dest);
		if (!mv) return board?.reset();
		const before = fen;
		const r = game.learnerMove(before, mv.uci);
		tick++;
		hintLevel = 0;
		if (r.kind === 'deviation') {
			// show the move on the board, then explain what the course plays
			push(mv, false);
			play('wrong');
			deviation = { expected: r.expected, played: mv.san };
			banner = undefined;
			return;
		}
		push(mv, r.kind === 'book');
		if (r.kind === 'book') {
			if (r.punished) {
				play('correct');
				banner = { kind: 'punished', text: `Punished! ${mv.san} is exactly how to answer that mistake.` };
			} else if (r.endOfBook) {
				banner = { kind: 'end', text: `That's the end of your prep, and you didn't miss a move! Now play it out against the ${LEVELS[level].label} bot.` };
			} else banner = undefined;
		} else if (banner?.kind !== 'end') banner = undefined;
		if (gameOver) return finish();
		setTimeout(botTurn, 150);
	}

	function retry() {
		history.pop();
		deviation = undefined;
		tick++;
	}

	function playOn() {
		game?.playOn();
		deviation = undefined;
		banner = { kind: 'info', text: 'Out of book. The engine takes over from here.' };
		tick++;
		if (gameOver) return finish();
		setTimeout(botTurn, 150);
	}

	function hint() {
		if (!myTurn || !inBook) return;
		hintLevel = Math.min(2, hintLevel + 1);
	}

	function takeback() {
		if (thinking || inBook || !history.length) return;
		history.pop();
		if (history.length && turnOf(fen) !== color) history.pop();
	}

	async function finish() {
		if (phase === 'done' || !game) return;
		phase = 'done';
		thinking = false;
		const covered = game.covered();
		const res = await completeSpar({
			bookMoves: game.bookMoves,
			bookHits: game.bookHits,
			punished: game.punished,
			perfect: game.perfect,
			covered,
			deviations: game.deviations
		});
		summary = {
			xp: res.xp,
			reviewed: res.reviewed,
			accuracy: game.bookMoves ? Math.round((game.bookHits / game.bookMoves) * 100) : 100,
			covered,
			deviations: [...new Map(game.deviations.map((d) => [`${d.ref.course}/${d.ref.variation}`, d.ref])).values()],
			punished: game.punished,
			perfect: game.perfect
		};
		play('complete');
	}

	const title = (r: LineRef) => titles.get(`${r.course}/${r.variation}`) ?? r.variation;
	const pgn = $derived(
		history.map((h, i) => ({ num: i % 2 === 0 ? `${i / 2 + 1}.` : '', san: h.san, book: h.book }))
	);
</script>

<svelte:head><title>Spar · OpenRep</title></svelte:head>

<div class="page spar" class:session={phase !== 'setup'}>
	{#if phase === 'setup'}
		<header class="head">
			<h1><Icon name="swords" size={28} /> Spar</h1>
			<p class="muted">
				Play a real game against a bot that knows your course. It follows your repertoire, picks the replies club players actually make, and sometimes walks into the traps you've learned. When the theory runs out, Stockfish takes over.
			</p>
		</header>
		<div class="setup card">
			<label class="field">
				<span>Repertoire</span>
				<select bind:value={choice}>
					{#each repChoices as r (r.side)}
						<option value={`rep:${r.side}`}>My {r.side === 'white' ? 'White' : 'Black'} repertoire ({r.slugs.map((s) => courseSummary(s)?.title).join(' + ')})</option>
					{/each}
					{#each courses as c (c.slug)}
						<option value={c.slug}>{c.title} ({c.mixed ? 'both colours' : `as ${c.side === 'white' ? 'White' : 'Black'}`})</option>
					{/each}
				</select>
			</label>
			{#if chosenMixed}
				<div class="field">
					<span>Your colour</span>
					<div class="seg" role="radiogroup" aria-label="Your colour">
						<button role="radio" aria-checked={sparSide === 'white'} class:on={sparSide === 'white'} onclick={() => (sparSide = 'white')}>White</button>
						<button role="radio" aria-checked={sparSide === 'black'} class:on={sparSide === 'black'} onclick={() => (sparSide = 'black')}>Black</button>
					</div>
				</div>
			{/if}
			<div class="field">
				<span>Opponent blunders</span>
				<div class="seg" role="radiogroup" aria-label="Opponent blunders">
					{#each BLUNDERS as b, i (i)}
						<button role="radio" aria-checked={blunders === i} class:on={blunders === i} onclick={() => (blunders = i)}>{b.label}</button>
					{/each}
				</div>
				<p class="muted small">{BLUNDERS[blunders].hint}</p>
			</div>
			<label class="field">
				<span>After the opening: <strong>{LEVELS[level].label}</strong> bot</span>
				<input type="range" min="0" max={LEVELS.length - 1} step="1" bind:value={level} />
			</label>
			<button class="btn primary lg" onclick={start} disabled={loading || !choice}><Icon name="play" size={18} /> Start game</button>
			<p class="muted small">Just want a free game from any position? <a class="link" href={href('/practice')}>Practice against Stockfish</a>.</p>
		</div>
	{:else}
		<nav class="crumbs">
			<button class="btn ghost" onclick={() => (phase = 'setup')}><Icon name="back" size={18} /> Setup</button>
		</nav>
		<div class="tl">
			<div class="tl-board">
				<div class="tl-meta">
					<span class="chip grow">{inBook ? `📖 In book${currentLines.length ? `: ${currentLines.join(' · ')}` : ''}` : '🤖 Out of book'}</span>
					{#if bookStat}<span class="chip accent">{bookStat} in book</span>{/if}
				</div>
				<Board
					bind:this={board}
					{fen}
					orientation={color}
					movableColor={myTurn ? color : undefined}
					{dests}
					{lastMove}
					check={chess.inCheck()}
					arrows={deviation ? deviationArrows : hintArrows}
					{highlights}
					onmove={onMove}
					label="Sparring board"
				/>
			</div>

			<section class="tl-panel card" aria-label="Game">
				<header class="tl-head">
					<span class="tag" class:warn={!inBook}>{inBook ? 'Repertoire' : 'Free play'}</span>
					<h2>{phase === 'done' ? 'Game over' : gameOver || (thinking ? 'Bot is thinking…' : myTurn ? 'Your move' : deviation ? 'Out of book!' : '…')}</h2>
				</header>
				<div class="tl-body">
					{#if phase === 'done' && summary}
						<div class="done-card">
							{#if summary.perfect || summary.accuracy === 100}<Confetti />{/if}
							<div class="icon">{summary.perfect ? '📖' : summary.accuracy >= 80 ? '🥊' : '💪'}</div>
							<h3>{summary.perfect ? 'Booked up!' : gameOver || 'Game finished'}</h3>
							<div class="stat-tiles">
								<div><strong>{summary.accuracy}%</strong><span>book accuracy</span></div>
								<div><strong>{summary.punished}</strong><span>punished</span></div>
								<div><strong>+{summary.xp}</strong><span>XP</span></div>
							</div>
							{#if summary.reviewed}<p class="muted small">{summary.reviewed} due {summary.reviewed === 1 ? 'line counts' : 'lines count'} as reviewed.</p>{/if}
							{#if summary.deviations.length}
								<div class="list">
									<strong>Lines to brush up</strong>
									{#each summary.deviations as d (d.course + d.variation)}
										<a href={href(`/courses/${d.course}/${d.variation}/drill`)}>{title(d)} →</a>
									{/each}
								</div>
							{:else if summary.covered.length}
								<div class="list">
									<strong>Lines played perfectly</strong>
									{#each summary.covered as c (c.course + c.variation)}<span>{title(c)}</span>{/each}
								</div>
							{/if}
							<div class="row">
								<button class="btn primary lg" onclick={start}><Icon name="play" size={18} /> Rematch</button>
								<button class="btn lg" onclick={() => (phase = 'setup')}>Change setup</button>
							</div>
						</div>
					{:else}
						{#if deviation}
							<div class="status-box wrong deviation">
								<div>
									<strong>{deviation.played} isn't in your repertoire.</strong>
									Your course plays <strong>{deviation.expected.map((m) => m.san).join(' or ')}</strong> here.
									{#if deviation.expected[0].comment}<p class="why">{deviation.expected[0].comment}</p>{/if}
								</div>
							</div>
							<div class="row">
								<button class="btn primary" onclick={retry}>↺ Try again</button>
								<button class="btn" onclick={playOn}>Play on anyway</button>
							</div>
						{:else if banner}
							<div class="status-box {banner.kind === 'punish' ? 'hint' : banner.kind === 'info' ? '' : 'correct'}">{banner.text}</div>
						{/if}
						<div class="moves" aria-label="Moves">
							{#if !pgn.length}<span class="muted small">No moves yet.</span>{/if}
							{#each pgn as m, i (i)}
								{#if m.num}<span class="num">{m.num}</span>{/if}<span class="san" class:book={m.book} class:last={i === pgn.length - 1}>{m.san}</span>
							{/each}
						</div>
						<p class="muted small legend"><span class="san book">Nf3</span> = played from your repertoire</p>
					{/if}
				</div>
				{#if phase === 'play'}
					<footer class="tl-actions">
						{#if inBook}
							<button class="btn" onclick={hint} disabled={!myTurn}>💡 Hint</button>
						{:else}
							<button class="btn" onclick={takeback} disabled={thinking || !history.length}>↶ Takeback</button>
						{/if}
						<button class="btn grow" onclick={finish}>{gameOver ? 'See results' : 'Finish game'}</button>
					</footer>
				{/if}
			</section>
		</div>
	{/if}
</div>

<style>
	.spar {
		max-width: 1440px;
	}
	.session {
		padding-top: clamp(10px, 2vw, 24px);
	}
	.head {
		display: grid;
		gap: 8px;
		margin-bottom: 18px;
		max-width: 70ch;
	}
	.head h1 {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.setup {
		max-width: 560px;
		padding: 24px;
		display: grid;
		gap: 20px;
	}
	.field {
		display: grid;
		gap: 8px;
		font-weight: 700;
	}
	.field select {
		font: inherit;
		font-weight: 600;
		padding: 10px 12px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		min-height: 44px;
	}
	.seg {
		display: flex;
		background: var(--surface-2);
		border-radius: 12px;
		padding: 4px;
		gap: 4px;
	}
	.seg button {
		flex: 1;
		border: 0;
		background: none;
		padding: 10px;
		border-radius: 9px;
		font: inherit;
		font-weight: 700;
		color: var(--muted);
		cursor: pointer;
	}
	.seg button.on {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow);
	}
	.small {
		font-size: 0.85rem;
		font-weight: 500;
	}
	.crumbs {
		margin-bottom: 8px;
	}
	.deviation {
		align-items: flex-start;
		font-weight: 500;
	}
	.why {
		margin-top: 6px;
		color: var(--text);
		font-size: 0.92rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.done-card .row {
		justify-content: center;
	}
	.moves {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 6px;
		font-variant-numeric: tabular-nums;
		font-weight: 650;
	}
	.num {
		color: var(--muted);
		font-size: 0.85rem;
		align-self: center;
	}
	.san {
		padding: 2px 6px;
		border-radius: 6px;
	}
	.san.book {
		background: var(--accent-soft);
		color: var(--accent-strong);
	}
	.san.last {
		outline: 2px solid var(--course-accent, var(--accent));
	}
	.legend .san {
		font-weight: 700;
	}
	.list {
		display: grid;
		gap: 4px;
		text-align: left;
		width: 100%;
		background: var(--surface-2);
		border-radius: var(--radius);
		padding: 12px 14px;
	}
	.link {
		color: var(--info);
		text-decoration: underline;
	}
	.list a {
		font-weight: 650;
		color: var(--info);
	}
</style>
