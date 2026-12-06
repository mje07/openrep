<script lang="ts">
	import MiniBoard from '#lib/board/MiniBoard.svelte';
	import type { CourseSummary } from '#lib/types';
	import { href } from '#lib/paths';

	let { course, stats }: { course: CourseSummary; stats?: { learned: number; total: number; due: number; pct: number } } = $props();
</script>

<a class="course-card card" href={href(`/courses/${course.slug}`)} style="--c: {course.accent}">
	<div class="preview">
		<MiniBoard fen={course.previewFen} orientation={course.side} />
	</div>
	<div class="body">
		<div class="meta">
			<span class="chip side-{course.mixed ? 'both' : course.side}">{course.mixed ? 'White & Black' : course.side === 'white' ? 'White' : 'Black'}</span>
			<span class="chip">Elo {course.elo[0]}–{course.elo[1]}</span>
			{#if !course.mixed}<span class="chip">{course.eco}</span>{/if}
		</div>
		<h3>{course.title}</h3>
		<p class="muted tagline">{course.tagline}</p>
		<div class="foot">
			{#if stats && stats.learned > 0}
				<div class="bar"><div style="width:{stats.pct * 100}%"></div></div>
				<span class="count">{stats.learned}/{stats.total}</span>
				{#if stats.due > 0}<span class="chip warn">{stats.due} due</span>{/if}
			{:else}
				<span class="muted small">{course.variationCount} lines{course.quizCount ? ` · ${course.quizCount} quizzes` : ''}{course.studyMinutes ? ` · ${course.studyMinutes} min study` : ''}</span>
			{/if}
		</div>
	</div>
</a>

<style>
	.course-card {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		transition:
			transform 0.2s var(--ease),
			box-shadow 0.2s;
	}
	.course-card:hover {
		transform: translateY(-3px);
		box-shadow: var(--shadow-l);
	}
	.preview {
		position: relative;
		padding: 16px 16px 0;
		background: linear-gradient(160deg, color-mix(in srgb, var(--c) 28%, var(--surface)), var(--surface));
	}
	.preview :global(.mini) {
		border-radius: 12px 12px 0 0;
		box-shadow: 0 -2px 18px rgb(0 0 0 / 12%);
	}
	.side-white {
		background: #fff;
		color: #222;
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.side-both {
		background: var(--surface-2);
		color: var(--text);
		border: 1px solid var(--border);
		font-weight: 800;
	}
	.side-black {
		background: #26231f;
		color: #fff;
	}
	.body {
		padding: 16px 18px 18px;
		display: grid;
		gap: 6px;
		flex: 1;
		align-content: start;
	}
	.meta {
		display: flex;
		gap: 6px;
		text-transform: capitalize;
	}
	.tagline {
		font-size: 0.92rem;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.foot {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 6px;
	}
	.bar {
		flex: 1;
		height: 8px;
		background: var(--surface-3);
		border-radius: 99px;
		overflow: hidden;
	}
	.bar div {
		height: 100%;
		background: var(--c);
		border-radius: inherit;
	}
	.count {
		font-weight: 750;
		font-size: 0.85rem;
	}
	.small {
		font-size: 0.85rem;
	}
	/* Phones: compact horizontal card */
	@media (max-width: 560px) {
		.course-card {
			flex-direction: row;
			align-items: stretch;
		}
		.preview {
			flex: none;
			width: 112px;
			padding: 12px;
			display: grid;
			align-items: center;
		}
		.preview :global(.mini) {
			border-radius: 8px;
		}
		.body {
			padding: 12px 14px 12px 4px;
			gap: 4px;
		}
		h3 {
			font-size: 1.02rem;
		}
		.tagline {
			font-size: 0.85rem;
		}
		.meta .chip {
			font-size: 0.72rem;
			padding: 0.15em 0.55em;
		}
	}
</style>
