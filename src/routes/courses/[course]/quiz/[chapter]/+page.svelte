<script lang="ts">
	import Quiz from '#lib/quiz/Quiz.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { href } from '#lib/paths';
	import { getQuiz } from '#lib/progress/store.svelte';

	let { data } = $props();
	const course = $derived(data.course);
	const chapter = $derived(course.chapters.find((c) => c.id === data.chapterId)!);
	const nextChapter = $derived(course.chapters[chapter.index]);

	let index = $state(0);
	let done = $state(false);
	$effect(() => {
		// reset when navigating between chapters
		data.chapterId;
		index = 0;
		done = false;
	});
	// every quiz in the chapter was just attempted, so lastClean reflects this session
	const clean = $derived(done ? chapter.quizzes.filter((q) => getQuiz({ course: course.slug, quiz: q.id })?.lastClean).length : 0);
</script>

<svelte:head><title>Quiz: {chapter.title} · {course.title} · OpenRep</title></svelte:head>

<div class="page session">
	<nav class="crumbs">
		<a href={href(`/courses/${course.slug}`)}><Icon name="back" size={18} /> {course.title}</a>
	</nav>
	{#if done}
		<div class="summary card">
			<div class="big">🧩</div>
			<h1>Chapter quiz complete</h1>
			<p class="muted">You solved <strong>{clean} of {chapter.quizzes.length}</strong> on the first try. Missed ones come back in your reviews.</p>
			<div class="row">
				<a class="btn primary lg" href={href(`/courses/${course.slug}/${chapter.variations[0].id}/drill`)}>Drill the lines</a>
				{#if nextChapter}<a class="btn lg" href={href(`/courses/${course.slug}`)}>Next: {nextChapter.title}</a>{/if}
			</div>
		</div>
	{:else}
		{#key `${data.chapterId}:${index}`}
			<Quiz
				{course}
				quiz={chapter.quizzes[index]}
				queueLabel={`Quiz ${index + 1} / ${chapter.quizzes.length}`}
				subtitle={`Chapter ${chapter.index}: ${chapter.title}`}
				nextLabel={index + 1 < chapter.quizzes.length ? 'Next quiz' : 'Finish'}
				onnext={() => (index + 1 < chapter.quizzes.length ? index++ : (done = true))}
			/>
		{/key}
	{/if}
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
	.summary {
		max-width: 560px;
		margin: 6vh auto;
		padding: 32px;
		text-align: center;
		display: grid;
		gap: 12px;
		justify-items: center;
	}
	.big {
		font-size: 3rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		justify-content: center;
	}
</style>
