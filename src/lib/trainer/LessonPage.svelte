<script lang="ts">
	import { goto } from '$app/navigation';
	import { href } from '#lib/paths';
	import Trainer from './Trainer.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { allVariations, findVariation } from '#lib/content';
	import type { Course } from '#lib/types';

	let { course, variationId, mode }: { course: Course; variationId: string; mode: 'learn' | 'drill' } = $props();

	const found = $derived(findVariation(course, variationId)!);
	const flat = $derived(allVariations(course));
	const nextVar = $derived(flat[found.flatIndex + 1]);
</script>

<svelte:head>
	<title>{mode === 'learn' ? 'Learn' : 'Drill'}: {found.variation.title} · {course.title} · OpenRep</title>
</svelte:head>

<div class="page lesson">
	<nav class="crumbs" aria-label="Breadcrumb">
		<a href={href(`/courses/${course.slug}`)}><Icon name="back" size={18} /> {course.title}</a>
		<div class="mode-switch" role="tablist" aria-label="Mode">
			<a role="tab" aria-selected={mode === 'learn'} class:on={mode === 'learn'} href={href(`/courses/${course.slug}/${variationId}/learn`)}>Learn</a>
			<a role="tab" aria-selected={mode === 'drill'} class:on={mode === 'drill'} href={href(`/courses/${course.slug}/${variationId}/drill`)}>Drill</a>
		</div>
	</nav>
	<!-- A fresh Trainer per line: its state (ply, drill...) belongs to one variation. -->
	{#key `${course.slug}/${variationId}/${mode}`}
	<Trainer
		{course}
		chapter={found.chapter}
		variation={found.variation}
		{mode}
		queueLabel={`Line ${found.flatIndex + 1} of ${flat.length}`}
		onnext={nextVar ? () => goto(href(`/courses/${course.slug}/${nextVar.id}/${mode}`)) : () => goto(href(`/courses/${course.slug}`))}
		nextLabel={nextVar ? 'Next line' : 'Back to course'}
	/>
	{/key}
</div>

<style>
	.lesson {
		max-width: 1440px;
		padding-top: clamp(10px, 2vw, 24px);
	}
	.crumbs {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 12px;
	}
	.crumbs > a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-weight: 700;
		color: var(--muted);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.crumbs > a:hover {
		color: var(--text);
	}
	.mode-switch {
		display: inline-flex;
		background: var(--surface-2);
		border-radius: 99px;
		padding: 3px;
		flex: none;
	}
	.mode-switch a {
		padding: 6px 16px;
		border-radius: 99px;
		font-weight: 750;
		font-size: 0.88rem;
		color: var(--muted);
	}
	.mode-switch a.on {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow);
	}
</style>
