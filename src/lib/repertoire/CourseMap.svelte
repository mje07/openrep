<script lang="ts">
	import CourseMap from './CourseMap.svelte';
	import type { MapNode } from './map';
	import type { LineStatus } from '#lib/progress/store.svelte';

	interface Props {
		node: MapNode;
		status: (id: string) => LineStatus;
		lineHref: (id: string) => string;
		root?: boolean;
	}
	let { node, status, lineHref, root = false }: Props = $props();
</script>

<div class="node" class:root>
	{#if node.moves.length}
		<div class="row">{node.moves.join(' ')}</div>
	{/if}
	{#each node.ends as e (e.id)}
		{@const st = status(e.id)}
		<a class="end {st}" href={lineHref(e.id)}>
			<span class="dot" aria-hidden="true"></span>
			<span class="t">{e.title}</span>
			{#if e.kind === 'trap'}<span class="chip danger">Trap</span>{/if}
			<span class="sr-only">({st})</span>
		</a>
	{/each}
	{#if node.children.length}
		<div class="kids" class:branch={node.children.length > 1}>
			{#each node.children as c, i (i)}
				<CourseMap node={c} {status} {lineHref} />
			{/each}
		</div>
	{/if}
</div>

<style>
	.node {
		display: grid;
		gap: 4px;
	}
	.row {
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		font-size: 0.9rem;
		line-height: 1.5;
	}
	.kids {
		display: grid;
		gap: 8px;
	}
	.kids.branch {
		padding-left: 14px;
		border-left: 2px solid var(--surface-3);
		margin-left: 4px;
	}
	.end {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 0.85rem;
		padding: 3px 8px 3px 4px;
		border-radius: 8px;
		width: fit-content;
		color: var(--muted);
	}
	.end:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.t {
		font-weight: 700;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		border: 2px solid var(--surface-3);
		flex: none;
	}
	.end.learned .dot,
	.end.learning .dot {
		background: var(--accent);
		border-color: var(--accent);
	}
	.end.mastered .dot {
		background: var(--warn);
		border-color: var(--warn);
	}
	.chip.danger {
		background: var(--danger-soft);
		color: var(--danger);
		font-size: 0.7rem;
		padding: 1px 7px;
	}
</style>
