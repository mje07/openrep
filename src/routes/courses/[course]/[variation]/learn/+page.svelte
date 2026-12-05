<script lang="ts">
	import LessonPage from '#lib/trainer/LessonPage.svelte';
	let { data } = $props();
</script>

<LessonPage course={data.course} variationId={data.variationId} mode="learn" />
