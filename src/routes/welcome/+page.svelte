<script lang="ts">
	import { goto } from '$app/navigation';
	import { courseSummary } from '#lib/content';
	import { href } from '#lib/paths';
	import { settings, saveSettings, type RatingBand } from '#lib/settings.svelte';
	import { recommend, RATING_LABELS, ROLE_LABEL, type Answers } from '#lib/onboarding';
	import MiniBoard from '#lib/board/MiniBoard.svelte';
	import Icon from '#lib/ui/Icon.svelte';

	let stepNo = $state(0);
	let rating: RatingBand | undefined = $state();
	let whiteFirst: Answers['whiteFirst'] | undefined = $state();
	let style: Answers['style'] | undefined = $state();

	const result = $derived(rating && whiteFirst && style ? recommend({ rating, whiteFirst, style }) : undefined);
	// let people swap a pick for any other course in the same slot
	let overrides: Record<string, string> = $state({});
	const picks = $derived((result?.picks ?? []).map((p) => ({ ...p, slug: overrides[p.role] ?? p.slug })));

	const E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
	const D4 = 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1';

	function choose<T>(set: (v: T) => void, v: T) {
		set(v);
		stepNo++;
	}

	const alternatives = (role: string) =>
		['italian', 'vienna', 'london', 'queens-gambit', 'caro-kann', 'scandinavian', 'sicilian-dragon', 'kings-indian', 'punish-bad-moves'].filter((s) => {
			const c = courseSummary(s);
			if (!c) return false;
			if (role === 'skills') return !!c.mixed;
			if (c.mixed) return false;
			if (role === 'white') return c.side === 'white';
			return c.side === 'black' && c.against === (role === 'vs-e4' ? 'e4' : 'd4');
		});

	function save() {
		if (!rating || !whiteFirst || !style || !result) return;
		settings.profile = { rating, whiteFirst, style, repertoire: picks.map((p) => p.slug), createdAt: Date.now() };
		settings.dailyGoal = result.dailyGoal;
		saveSettings();
		goto(href('/'));
	}
</script>

<svelte:head><title>Build your repertoire · OpenRep</title></svelte:head>

<div class="page welcome">
	<div class="progress" aria-hidden="true">
		{#each [0, 1, 2, 3] as i (i)}<span class:on={stepNo >= i}></span>{/each}
	</div>

	{#if stepNo === 0}
		<section class="q">
			<p class="kicker">Step 1 of 3</p>
			<h1>How strong are you?</h1>
			<p class="muted">Your online rating, roughly. We use it to pick openings at the right level and set a sensible daily goal.</p>
			<div class="options">
				{#each Object.entries(RATING_LABELS) as [k, label] (k)}
					<button class="opt card" class:on={rating === k} onclick={() => choose((v) => (rating = v), k as RatingBand)}>{label}</button>
				{/each}
			</div>
		</section>
	{:else if stepNo === 1}
		<section class="q">
			<p class="kicker">Step 2 of 3</p>
			<h1>As White, what's your first move?</h1>
			<p class="muted">Not sure? 1.e4 leads to open, tactical games. 1.d4 is a little calmer and more strategic.</p>
			<div class="options two">
				<button class="opt card big" class:on={whiteFirst === 'e4'} onclick={() => choose((v) => (whiteFirst = v), 'e4' as const)}>
					<MiniBoard fen={E4} />
					<strong>1.e4</strong>
					<span class="muted">Open and tactical</span>
				</button>
				<button class="opt card big" class:on={whiteFirst === 'd4'} onclick={() => choose((v) => (whiteFirst = v), 'd4' as const)}>
					<MiniBoard fen={D4} />
					<strong>1.d4</strong>
					<span class="muted">Solid and strategic</span>
				</button>
			</div>
			<button class="btn ghost" onclick={() => stepNo--}><Icon name="back" size={18} /> Back</button>
		</section>
	{:else if stepNo === 2}
		<section class="q">
			<p class="kicker">Step 3 of 3</p>
			<h1>What kind of games do you enjoy?</h1>
			<div class="options two">
				<button class="opt card big" class:on={style === 'solid'} onclick={() => choose((v) => (style = v), 'solid' as const)}>
					<span class="emoji">🛡️</span>
					<strong>Solid</strong>
					<span class="muted">Safe positions, clear plans, grind them down.</span>
				</button>
				<button class="opt card big" class:on={style === 'sharp'} onclick={() => choose((v) => (style = v), 'sharp' as const)}>
					<span class="emoji">⚔️</span>
					<strong>Sharp</strong>
					<span class="muted">Attacks, gambits and tactics from move one.</span>
				</button>
			</div>
			<button class="btn ghost" onclick={() => stepNo--}><Icon name="back" size={18} /> Back</button>
		</section>
	{:else}
		<section class="q">
			<p class="kicker">Your repertoire</p>
			<h1>Here's a complete repertoire for you</h1>
			<p class="muted">One opening as White, and one answer to each of White's main first moves. You can swap any of them.</p>
			<div class="picks">
				{#each picks as p (p.role)}
					{@const c = courseSummary(p.slug)}
					{#if c}
						<article class="pick card" style="--c:{c.accent}">
							<div class="pb"><MiniBoard fen={c.previewFen} orientation={c.side} /></div>
							<div class="pt">
								<span class="chip">{ROLE_LABEL[p.role]}</span>
								<h2>{c.title}</h2>
								<p class="muted small">{p.slug === result?.picks.find((x) => x.role === p.role)?.slug ? p.why : c.tagline}</p>
								<label class="swap">
									<span class="sr-only">Swap {ROLE_LABEL[p.role]} course</span>
									<select value={p.slug} onchange={(e) => (overrides[p.role] = e.currentTarget.value)}>
										{#each alternatives(p.role) as s (s)}<option value={s}>{courseSummary(s)?.title}</option>{/each}
									</select>
								</label>
							</div>
						</article>
					{/if}
				{/each}
			</div>
			<p class="muted small">Daily goal: <strong>{result?.dailyGoal} XP</strong> (about {Math.round((result?.dailyGoal ?? 60) / 6)} minutes). Change it any time in your profile.</p>
			<div class="row">
				<button class="btn primary lg" onclick={save}>Start training <Icon name="play" size={18} /></button>
				<button class="btn ghost" onclick={() => stepNo--}><Icon name="back" size={18} /> Back</button>
			</div>
		</section>
	{/if}
</div>

<style>
	.welcome {
		max-width: 860px;
		padding-top: clamp(16px, 4vw, 48px);
	}
	.progress {
		display: flex;
		gap: 6px;
		margin-bottom: 28px;
	}
	.progress span {
		flex: 1;
		height: 6px;
		border-radius: 99px;
		background: var(--surface-3);
		transition: background 0.3s;
	}
	.progress span.on {
		background: var(--accent);
	}
	.q {
		display: grid;
		gap: 14px;
		justify-items: start;
		animation: pop-in 0.3s var(--ease);
	}
	.kicker {
		font-weight: 800;
		color: var(--accent-strong);
		text-transform: uppercase;
		letter-spacing: 0.06em;
		font-size: 0.8rem;
	}
	h1 {
		font-size: clamp(1.6rem, 4vw, 2.3rem);
	}
	.options {
		display: grid;
		gap: 10px;
		width: 100%;
		margin: 8px 0;
	}
	.options.two {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
	}
	.opt {
		text-align: left;
		padding: 16px 18px;
		font: inherit;
		font-weight: 700;
		font-size: 1.05rem;
		color: var(--text);
		cursor: pointer;
		border: 2px solid var(--border);
		transition:
			border-color 0.15s,
			transform 0.15s var(--ease);
	}
	.opt:hover {
		border-color: var(--accent);
		transform: translateY(-1px);
	}
	.opt.on {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.opt.big {
		display: grid;
		gap: 8px;
		justify-items: center;
		text-align: center;
	}
	.opt.big :global(.mini) {
		width: min(100%, 180px);
	}
	.opt.big strong {
		font-size: 1.3rem;
	}
	.opt.big .muted {
		font-weight: 500;
		font-size: 0.92rem;
	}
	.emoji {
		font-size: 2.4rem;
	}
	.picks {
		display: grid;
		gap: 12px;
		width: 100%;
	}
	.pick {
		display: flex;
		gap: 16px;
		padding: 14px;
		align-items: center;
		border-left: 5px solid var(--c);
	}
	.pb {
		width: 110px;
		flex: none;
	}
	.pt {
		display: grid;
		gap: 6px;
		justify-items: start;
		min-width: 0;
	}
	.pt h2 {
		font-size: 1.2rem;
	}
	.small {
		font-size: 0.9rem;
	}
	.swap select {
		font: inherit;
		font-size: 0.85rem;
		font-weight: 650;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		border-radius: 10px;
		padding: 6px 10px;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
	}
	@media (max-width: 520px) {
		.pb {
			width: 84px;
		}
	}
</style>
