<script lang="ts">
	import { onMount } from 'svelte';
	import { progress, streak, today, exportProgress, importProgress, resetProgress, learnedLines } from '#lib/progress/store.svelte';
	import { ACHIEVEMENTS } from '#lib/progress/achievements';
	import { levelInfo, levelTitle } from '#lib/progress/levels';
	import { settings, saveSettings, type BoardTheme, type Theme } from '#lib/settings.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import ProgressRing from '#lib/ui/ProgressRing.svelte';
	import MiniBoard from '#lib/board/MiniBoard.svelte';

	let mounted = $state(false);
	onMount(() => (mounted = true));

	const lvl = $derived(levelInfo(mounted ? progress.xp : 0));
	const lines = $derived(mounted ? Object.values(progress.lines) : []);
	const stats = $derived([
		{ label: 'Total XP', value: mounted ? progress.xp : 0 },
		{ label: 'Day streak', value: mounted ? streak() : 0 },
		{ label: 'Lines learned', value: mounted ? learnedLines().length : 0 },
		{ label: 'Drills', value: lines.reduce((n, l) => n + l.drills, 0) },
		{ label: 'Perfect drills', value: lines.reduce((n, l) => n + l.perfect, 0) },
		{ label: 'Reviews', value: mounted ? progress.reviews : 0 }
	]);

	// 16-week activity heatmap, Monday-first columns
	const heat = $derived.by(() => {
		const weeks: { date: string; xp: number; future: boolean }[][] = [];
		const end = new Date();
		const start = new Date(end);
		start.setDate(end.getDate() - 7 * 15 - ((end.getDay() + 6) % 7));
		const d = new Date(start);
		for (let w = 0; w < 16; w++) {
			const col = [];
			for (let i = 0; i < 7; i++) {
				const key = today(d);
				col.push({ date: key, xp: mounted ? (progress.days[key] ?? 0) : 0, future: d > end });
				d.setDate(d.getDate() + 1);
			}
			weeks.push(col);
		}
		return weeks;
	});
	const heatLevel = (xp: number) => (xp === 0 ? 0 : xp < 20 ? 1 : xp < 60 ? 2 : xp < 150 ? 3 : 4);

	const boards: { id: BoardTheme; label: string }[] = [
		{ id: 'green', label: 'Green' },
		{ id: 'wood', label: 'Wood' },
		{ id: 'ocean', label: 'Ocean' },
		{ id: 'slate', label: 'Slate' }
	];
	const themes: { id: Theme; label: string }[] = [
		{ id: 'system', label: 'System' },
		{ id: 'light', label: 'Light' },
		{ id: 'dark', label: 'Dark' }
	];

	function download() {
		const blob = new Blob([exportProgress()], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `openrep-progress-${today()}.json`;
		a.click();
		URL.revokeObjectURL(a.href);
	}

	let fileInput: HTMLInputElement;
	async function onImport(e: Event) {
		const f = (e.target as HTMLInputElement).files?.[0];
		if (!f) return;
		try {
			importProgress(await f.text());
			toast({ kind: 'info', title: 'Progress imported', body: 'Welcome back!' });
		} catch (err) {
			toast({ kind: 'error', title: 'Import failed', body: (err as Error).message });
		}
		fileInput.value = '';
	}

	function reset() {
		if (confirm('Erase all progress on this device? This cannot be undone. (Export first if you want a backup.)')) {
			resetProgress();
			toast({ kind: 'info', title: 'Progress reset' });
		}
	}

	const previewFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
</script>

<svelte:head><title>Profile · OpenRep</title></svelte:head>

<div class="page">
	<header class="profile card">
		<ProgressRing value={lvl.pct} size={104} stroke={9} label="Progress to next level">
			<span class="lv"><small>Level</small>{lvl.level}</span>
		</ProgressRing>
		<div>
			<h1>{levelTitle(lvl.level)}</h1>
			<p class="muted">{lvl.into} / {lvl.span} XP to level {lvl.level + 1}</p>
			<p class="muted small">Your progress is saved in this browser. Export it to back it up or move it to another device.</p>
		</div>
	</header>

	<section class="stats">
		{#each stats as s (s.label)}
			<div class="stat card"><strong>{s.value.toLocaleString()}</strong><span>{s.label}</span></div>
		{/each}
	</section>

	<section class="section card pad">
		<h2>Activity</h2>
		<div class="heat" role="img" aria-label="Practice activity over the last 16 weeks">
			{#each heat as col, i (i)}
				<div class="col">
					{#each col as c (c.date)}
						<span class="cell l{heatLevel(c.xp)}" class:future={c.future} title="{c.date}: {c.xp} XP"></span>
					{/each}
				</div>
			{/each}
		</div>
	</section>

	<section class="section">
		<h2>Achievements <span class="muted count">{mounted ? Object.keys(progress.achievements).length : 0}/{ACHIEVEMENTS.length}</span></h2>
		<div class="ach-grid">
			{#each ACHIEVEMENTS as a (a.id)}
				{@const got = mounted && progress.achievements[a.id]}
				<div class="ach card" class:locked={!got}>
					<span class="ach-icon">{a.icon}</span>
					<div>
						<strong>{a.title}</strong>
						<p class="muted small">{a.description}</p>
						{#if got}<p class="tiny">Unlocked {new Date(got).toLocaleDateString()}</p>{/if}
					</div>
				</div>
			{/each}
		</div>
	</section>

	<section class="section card pad settings" id="settings">
		<h2>Settings</h2>

		<div class="setting">
			<span class="label">Theme</span>
			<div class="seg">
				{#each themes as t (t.id)}
					<button class:on={settings.theme === t.id} onclick={() => { settings.theme = t.id; saveSettings(); }}>{t.label}</button>
				{/each}
			</div>
		</div>

		<div class="setting col">
			<span class="label">Board</span>
			<div class="boards">
				{#each boards as b (b.id)}
					<button class="board-opt" class:on={settings.board === b.id} data-board={b.id} onclick={() => { settings.board = b.id; saveSettings(); }}>
						<span class="swatch" data-b={b.id}><span></span><span></span><span></span><span></span></span>
						{b.label}
					</button>
				{/each}
			</div>
			<div class="preview"><MiniBoard fen={previewFen} /></div>
		</div>

		<label class="setting"><span class="label">Sound effects</span><input type="checkbox" bind:checked={settings.sound} onchange={saveSettings} /></label>
		<label class="setting"><span class="label">Board coordinates</span><input type="checkbox" bind:checked={settings.coordinates} onchange={saveSettings} /></label>
		<label class="setting"><span class="label">Opening explorer tab</span><input type="checkbox" bind:checked={settings.explorer} onchange={saveSettings} /></label>
		<label class="setting"><span class="label">Auto-advance after a perfect drill</span><input type="checkbox" bind:checked={settings.autoNext} onchange={saveSettings} /></label>
		<label class="setting">
			<span class="label">Animation speed</span>
			<select bind:value={settings.animation} onchange={saveSettings}>
				<option value={0}>Off</option>
				<option value={150}>Fast</option>
				<option value={220}>Normal</option>
				<option value={350}>Slow</option>
			</select>
		</label>
		<label class="setting">
			<span class="label">Daily goal</span>
			<select bind:value={settings.dailyGoal} onchange={saveSettings}>
				<option value={30}>Casual · 30 XP</option>
				<option value={60}>Regular · 60 XP</option>
				<option value={120}>Serious · 120 XP</option>
				<option value={250}>Intense · 250 XP</option>
			</select>
		</label>
	</section>

	<section class="section card pad">
		<h2>Your data</h2>
		<p class="muted">Everything stays on this device. There are no accounts and no tracking.</p>
		<div class="data-actions">
			<button class="btn" onclick={download}>⬇ Export progress</button>
			<button class="btn" onclick={() => fileInput.click()}>⬆ Import progress</button>
			<input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={onImport} />
			<button class="btn danger" onclick={reset}>Reset everything</button>
		</div>
	</section>
</div>

<style>
	.profile {
		display: flex;
		align-items: center;
		gap: 24px;
		padding: clamp(18px, 3vw, 32px);
		flex-wrap: wrap;
	}
	.lv {
		display: grid;
		text-align: center;
		font-size: 1.8rem;
		line-height: 1;
	}
	.lv small {
		font-size: 0.65rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted);
	}
	.small {
		font-size: 0.85rem;
	}
	.tiny {
		font-size: 0.75rem;
		color: var(--accent-strong);
		font-weight: 700;
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 12px;
		margin-top: 16px;
	}
	.stat {
		padding: 16px;
		display: grid;
		gap: 2px;
	}
	.stat strong {
		font-size: 1.6rem;
		font-weight: 850;
	}
	.stat span {
		color: var(--muted);
		font-size: 0.82rem;
		font-weight: 700;
	}
	.section {
		margin-top: 24px;
	}
	.section h2 {
		margin-bottom: 14px;
	}
	.pad {
		padding: clamp(18px, 3vw, 28px);
	}
	.count {
		font-size: 1rem;
		font-weight: 650;
	}
	.heat {
		display: flex;
		gap: 4px;
		overflow-x: auto;
		padding-bottom: 4px;
	}
	.col {
		display: grid;
		gap: 4px;
	}
	.cell {
		width: clamp(12px, 3.2vw, 18px);
		aspect-ratio: 1;
		border-radius: 4px;
		background: var(--surface-3);
	}
	.cell.l1 {
		background: color-mix(in srgb, var(--accent) 30%, var(--surface-3));
	}
	.cell.l2 {
		background: color-mix(in srgb, var(--accent) 55%, var(--surface-3));
	}
	.cell.l3 {
		background: color-mix(in srgb, var(--accent) 80%, var(--surface-3));
	}
	.cell.l4 {
		background: var(--accent);
	}
	.cell.future {
		opacity: 0.25;
	}
	.ach-grid {
		display: grid;
		gap: 12px;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
	}
	.ach {
		display: flex;
		gap: 14px;
		padding: 16px;
		align-items: center;
	}
	.ach-icon {
		font-size: 2rem;
		width: 52px;
		height: 52px;
		display: grid;
		place-items: center;
		background: var(--warn-soft);
		border-radius: 16px;
		flex: none;
	}
	.ach.locked .ach-icon {
		filter: grayscale(1);
		opacity: 0.45;
		background: var(--surface-2);
	}
	.ach.locked strong {
		color: var(--muted);
	}
	.settings {
		display: grid;
		gap: 4px;
	}
	.setting {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 12px 0;
		border-bottom: 1px solid var(--border);
		flex-wrap: wrap;
	}
	.setting.col {
		display: grid;
		justify-content: stretch;
	}
	.setting:last-child {
		border-bottom: 0;
	}
	.label {
		font-weight: 700;
	}
	.setting input[type='checkbox'] {
		appearance: none;
		width: 48px;
		height: 28px;
		border-radius: 99px;
		background: var(--surface-3);
		position: relative;
		cursor: pointer;
		transition: background 0.2s;
		flex: none;
	}
	.setting input[type='checkbox']::after {
		content: '';
		position: absolute;
		top: 3px;
		left: 3px;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 1px 3px rgb(0 0 0 / 25%);
		transition: transform 0.2s var(--ease);
	}
	.setting input[type='checkbox']:checked {
		background: var(--accent);
	}
	.setting input[type='checkbox']:checked::after {
		transform: translateX(20px);
	}
	select {
		font: inherit;
		padding: 8px 12px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		min-height: 44px;
	}
	.seg {
		display: inline-flex;
		background: var(--surface-2);
		border-radius: 99px;
		padding: 3px;
	}
	.seg button {
		border: 0;
		background: none;
		padding: 8px 14px;
		border-radius: 99px;
		font-weight: 700;
		font-size: 0.88rem;
		cursor: pointer;
		color: var(--muted);
	}
	.seg button.on {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow);
	}
	.boards {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}
	.board-opt {
		display: grid;
		justify-items: center;
		gap: 6px;
		padding: 8px;
		border-radius: 14px;
		border: 2px solid transparent;
		background: var(--surface-2);
		font-weight: 700;
		font-size: 0.82rem;
		cursor: pointer;
	}
	.board-opt.on {
		border-color: var(--accent);
	}
	.swatch {
		display: grid;
		grid-template-columns: 1fr 1fr;
		width: 44px;
		height: 44px;
		border-radius: 8px;
		overflow: hidden;
	}
	.swatch span:nth-child(1),
	.swatch span:nth-child(4) {
		background: var(--l);
	}
	.swatch span:nth-child(2),
	.swatch span:nth-child(3) {
		background: var(--d);
	}
	.swatch[data-b='green'] {
		--l: #eeeed5;
		--d: #7c9a5e;
	}
	.swatch[data-b='wood'] {
		--l: #f0d9b5;
		--d: #b58863;
	}
	.swatch[data-b='ocean'] {
		--l: #dee3e6;
		--d: #8ca2ad;
	}
	.swatch[data-b='slate'] {
		--l: #c9cdd4;
		--d: #6e7685;
	}
	.preview {
		width: min(240px, 100%);
		margin-top: 8px;
	}
	.data-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 14px;
	}
</style>
