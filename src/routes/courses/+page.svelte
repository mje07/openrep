<script lang="ts">
	import { onMount } from 'svelte';
	import { courses } from '#lib/content';
	import { courseStats } from '#lib/progress/store.svelte';
	import CourseCard from '#lib/ui/CourseCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';

	let q = $state('');
	let side: 'all' | 'white' | 'black' = $state('all');
	let level: 'all' | 'beginner' | 'intermediate' | 'advanced' = $state('all');
	let mounted = $state(false);
	onMount(() => (mounted = true));

	const list = $derived(
		courses.filter(
			(c) =>
				(side === 'all' || c.side === side) &&
				(level === 'all' || c.level === level) &&
				(!q || `${c.title} ${c.tagline} ${c.eco}`.toLowerCase().includes(q.toLowerCase()))
		)
	);
</script>

<svelte:head><title>Courses · OpenRep</title></svelte:head>

<div class="page">
	<header class="head">
		<h1>Courses</h1>
		<p class="muted">Complete opening repertoires, explained move by move. All free.</p>
	</header>

	<div class="filters">
		<label class="search">
			<Icon name="search" size={18} />
			<span class="sr-only">Search courses</span>
			<input type="search" bind:value={q} placeholder="Search openings, e.g. Sicilian or C50" />
		</label>
		<div class="seg" role="radiogroup" aria-label="Side">
			{#each [['all', 'All'], ['white', 'White'], ['black', 'Black']] as [v, l] (v)}
				<button role="radio" aria-checked={side === v} class:on={side === v} onclick={() => (side = v as typeof side)}>{l}</button>
			{/each}
		</div>
		<div class="seg" role="radiogroup" aria-label="Level">
			{#each [['all', 'Any level'], ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']] as [v, l] (v)}
				<button role="radio" aria-checked={level === v} class:on={level === v} onclick={() => (level = v as typeof level)}>{l}</button>
			{/each}
		</div>
	</div>

	{#if list.length}
		<div class="grid">
			{#each list as c (c.slug)}
				<CourseCard course={c} stats={mounted ? courseStats(c.slug) : undefined} />
			{/each}
		</div>
	{:else}
		<p class="muted empty">No courses match those filters.</p>
	{/if}
</div>

<style>
	.head {
		display: grid;
		gap: 6px;
		margin-bottom: 20px;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-bottom: 24px;
		align-items: center;
	}
	.search {
		flex: 1 1 260px;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0 14px;
		border-radius: 99px;
		background: var(--surface);
		border: 1px solid var(--border);
		color: var(--muted);
		min-height: 44px;
	}
	.search:focus-within {
		border-color: var(--accent);
	}
	.search input {
		flex: 1;
		border: 0;
		background: none;
		font: inherit;
		color: var(--text);
		outline: none;
		min-width: 0;
	}
	.seg {
		display: inline-flex;
		background: var(--surface-2);
		border-radius: 99px;
		padding: 3px;
		overflow-x: auto;
		max-width: 100%;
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
		white-space: nowrap;
	}
	.seg button.on {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow);
	}
	.grid {
		display: grid;
		gap: 18px;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr));
	}
	.empty {
		padding: 40px 0;
		text-align: center;
	}
</style>
