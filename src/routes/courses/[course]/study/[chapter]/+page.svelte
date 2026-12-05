<script lang="ts">
	import StudyPlayer from '#lib/study/StudyPlayer.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { href } from '#lib/paths';
	import type { Study } from '#lib/types';

	let { data } = $props();
	const course = $derived(data.course);
	const chapter = $derived(course.chapters.find((c) => c.id === data.chapterId)!);
	const next = $derived(
		[
			chapter.variations[0] && { label: 'Learn the lines', href: href(`/courses/${course.slug}/${chapter.variations[0].id}/learn`) },
			chapter.quizzes.length && { label: 'Take the quiz', href: href(`/courses/${course.slug}/quiz/${chapter.id}`) }
		].filter(Boolean) as { label: string; href: string }[]
	);
</script>

<svelte:head><title>Study: {chapter.study?.title} · {course.title} · OpenRep</title></svelte:head>

<div class="page session">
	<nav class="crumbs">
		<a href={href(`/courses/${course.slug}`)}><Icon name="back" size={18} /> {course.title}</a>
	</nav>
	{#key data.chapterId}
		<StudyPlayer {course} chapter={{ ...chapter, study: chapter.study as Study }} {next} />
	{/key}
</div>

<style>
	.session {
		max-width: 1440px;
		padding-top: clamp(10px, 2vw, 24px);
	}
	.crumbs {
		margin-bottom: 12px;
	}
	.crumbs a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-weight: 700;
		color: var(--muted);
	}
</style>
