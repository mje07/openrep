<script lang="ts">
	import { onMount } from 'svelte';
	import { href } from '#lib/paths';
	import { courseStats, lineStatus, isDue, getLine, progress, type LineStatus } from '#lib/progress/store.svelte';
	import { chapterSteps, nextStep, STEP_VERB } from '#lib/progress/flow';
	import { buildMap } from '#lib/repertoire/map';
	import CourseMap from '#lib/repertoire/CourseMap.svelte';
	import ProgressRing from '#lib/ui/ProgressRing.svelte';
	import VideoEmbed from '#lib/ui/VideoEmbed.svelte';
	import Icon from '#lib/ui/Icon.svelte';

	let { data } = $props();
	const course = $derived(data.course);

	let mounted = $state(false);
	onMount(() => (mounted = true));

	const stats = $derived(mounted ? courseStats(course.slug) : { total: 0, learned: 0, mastered: 0, due: 0, pct: 0 });
	// re-read progress-derived values whenever progress changes (xp changes on every completion)
	const next = $derived(mounted ? (progress.xp, nextStep(course)) : undefined);
	const stepsOf = (ch: (typeof course.chapters)[number]) => (mounted ? (progress.xp, chapterSteps(course, ch)) : chapterSteps(course, ch).map((s) => ({ ...s, done: false })));
	const lineCount = $derived(course.chapters.reduce((n, c) => n + c.variations.length, 0));
	const quizCount = $derived(course.chapters.reduce((n, c) => n + c.quizzes.length, 0));
	const studyMinutes = $derived(course.chapters.reduce((n, c) => n + (c.study?.minutes ?? 0), 0));
	const map = $derived(buildMap(course));
	let showMap = $state(false);
	const statusOf = (id: string): LineStatus => (mounted ? lineStatus({ course: course.slug, variation: id }) : 'new');
	const dueOf = (id: string) => mounted && isDue({ course: course.slug, variation: id });
	const statusLabel: Record<LineStatus, string> = { new: 'New', learned: 'Learned', learning: 'Learning', mastered: 'Mastered' };
	let open: Record<string, boolean> = $state({});
	const isOpen = (id: string, i: number) => open[id] ?? i === 0;
</script>

<svelte:head>
	<title>{course.title} · OpenRep</title>
	<meta name="description" content={course.tagline} />
</svelte:head>

<div class="page" style="--c: {course.accent}">
	<a class="back" href={href('/courses')}><Icon name="back" size={18} /> All courses</a>

	<header class="hero card">
		<div class="hero-main">
			<div class="chips">
				<span class="chip side-{course.mixed ? 'both' : course.side}">{course.mixed ? 'Play both colours' : `Play as ${course.side === 'white' ? 'White' : 'Black'}`}</span>
				<span class="chip">Elo {course.elo[0]}–{course.elo[1]}</span>
				{#if !course.mixed}<span class="chip">ECO {course.eco}</span>{/if}
			</div>
			<h1>{course.title}</h1>
			<p class="tagline">{course.tagline}</p>
			<p class="muted desc">{course.description}</p>
			<ul class="totals" aria-label="Course contents">
				<li><strong>{lineCount}</strong> lines</li>
				{#if quizCount}<li><strong>{quizCount}</strong> quizzes</li>{/if}
				{#if studyMinutes}<li><strong>{studyMinutes}</strong> min of studies</li>{/if}
				<li><strong>{course.chapters.length}</strong> chapters</li>
			</ul>
			<div class="cta">
				{#if next}
					<a class="btn primary lg" href={next.step.href}>
						<Icon name="play" size={18} />
						{stats.learned || Object.keys(progress.studies).some((k) => k.startsWith(course.slug + '/')) ? 'Continue' : 'Start course'}: {STEP_VERB[next.step.kind].toLowerCase()}
					</a>
				{:else if mounted}
					<span class="chip accent">Course complete 🎉</span>
				{/if}
				<a class="btn lg" href={href(`/spar?course=${course.slug}`)}><Icon name="swords" size={18} /> Spar</a>
				{#if stats.due > 0}
					<a class="btn lg" href={href(`/review?course=${course.slug}`)}><Icon name="repeat" size={18} /> Review {stats.due} due</a>
				{/if}
				{#if stats.learned > 0}
					<a class="btn lg" href={href(`/review?mode=shuffle&course=${course.slug}`)}><Icon name="shuffle" size={18} /> Drill Shuffle</a>
				{/if}
			</div>
		</div>
		<div class="hero-stats">
			<ProgressRing value={stats.pct} size={112} stroke={10} color={course.accent} label="Course progress">
				<span class="ring-pct">{Math.round(stats.pct * 100)}%</span>
			</ProgressRing>
			<dl>
				<div><dt>Learned</dt><dd>{stats.learned}/{course.chapters.reduce((n, c) => n + c.variations.length, 0)}</dd></div>
				<div><dt>Mastered</dt><dd>{stats.mastered}</dd></div>
				<div><dt>Due</dt><dd>{stats.due}</dd></div>
			</dl>
		</div>
	</header>

	<div class="layout">
		<section class="chapters" aria-label="Chapters">
			{#each course.chapters as ch, ci (ch.id)}
				{@const learnedInCh = ch.variations.filter((v) => statusOf(v.id) !== 'new').length}
				<article class="chapter card">
					<button class="ch-head" aria-expanded={isOpen(ch.id, ci)} onclick={() => (open[ch.id] = !isOpen(ch.id, ci))}>
						<span class="ch-num">{ch.index}</span>
						<span class="ch-text">
							<h2>{ch.title}</h2>
							<span class="muted">{ch.summary}</span>
						</span>
						<span class="ch-count">{learnedInCh}/{ch.variations.length}</span>
						<span class="chev" class:open={isOpen(ch.id, ci)} aria-hidden="true">▾</span>
					</button>
					{#if isOpen(ch.id, ci)}
						<ol class="flow" aria-label="Chapter steps">
							{#each stepsOf(ch) as s, si (s.kind)}
								<li>
									<a class="step {s.kind}" class:done={s.done} class:next={next?.chapter.id === ch.id && next.step.kind === s.kind} href={s.href}>
										<span class="step-ico">{#if s.done}<Icon name="check" size={16} />{:else}{si + 1}{/if}</span>
										<span class="step-txt"><strong>{s.label}</strong><span>{s.detail}</span></span>
									</a>
								</li>
							{/each}
						</ol>
						<ul class="lines">
							{#each ch.variations as v (v.id)}
								{@const st = statusOf(v.id)}
								{@const lp = mounted ? getLine({ course: course.slug, variation: v.id }) : undefined}
								<li class="line">
									<span class="status {st}" title={statusLabel[st]}>
										{#if st === 'new'}<span class="ring-dot"></span>{:else if st === 'mastered'}👑{:else}<Icon name="check" size={16} />{/if}
									</span>
									<a class="line-main" href={href(`/courses/${course.slug}/${v.id}/learn`)}>
										<strong>{v.title}</strong>
										<span class="muted small">
											{#if v.kind === 'trap'}<span class="chip danger">Trap</span>{/if}
											{v.userMoves} moves
											{#if lp?.drills}· {lp.drills} drills{/if}
											{#if dueOf(v.id)}<span class="chip warn">Due</span>{/if}
										</span>
									</a>
									<div class="line-actions">
										<a class="btn {st === 'new' ? 'primary' : ''}" href={href(`/courses/${course.slug}/${v.id}/learn`)}>Learn</a>
										<a class="btn {st !== 'new' ? 'primary' : ''}" href={href(`/courses/${course.slug}/${v.id}/drill`)}>Drill</a>
									</div>
								</li>
							{/each}
						</ul>
					{/if}
				</article>
			{/each}
		</section>

		<aside class="side">
			<section class="card side-card">
				<button class="map-toggle" aria-expanded={showMap} onclick={() => (showMap = !showMap)}>
					<h3><Icon name="map" size={18} /> Course map</h3>
					<span class="chev" class:open={showMap} aria-hidden="true">▾</span>
				</button>
				{#if showMap}
					<div class="map">
						<CourseMap node={map} root status={statusOf} lineHref={(id) => href(`/courses/${course.slug}/${id}/learn`)} />
					</div>
				{:else}
					<p class="muted tiny">Every line in this course as one move tree, coloured by your progress.</p>
				{/if}
			</section>
			{#if course.videos.length}
				<section class="card side-card">
					<h3><Icon name="video" size={18} /> Video lessons</h3>
					{#each course.videos as v (v.id)}
						<VideoEmbed id={v.id} title={v.title} start={v.start} />
					{/each}
					<p class="muted tiny">Videos are embedded from YouTube and belong to their creators. Our written explanations are original.</p>
				</section>
			{/if}
			<section class="card side-card">
				<h3><Icon name="info" size={18} /> Sources & licence</h3>
				<ul class="sources">
					{#each course.sources as s (s.url)}
						<li><a href={s.url} target="_blank" rel="noopener">{s.title}</a> <span class="muted">({s.license})</span></li>
					{/each}
				</ul>
				<p class="muted tiny">Course text is licensed CC BY-SA 4.0. <a href={href('/credits')}>Credits</a></p>
			</section>
		</aside>
	</div>
</div>

<style>
	.back {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-weight: 700;
		color: var(--muted);
		margin-bottom: 14px;
	}
	.back:hover {
		color: var(--text);
	}
	.hero {
		display: grid;
		gap: 24px;
		padding: clamp(20px, 3.5vw, 36px);
		background:
			radial-gradient(900px 300px at 0% 0%, color-mix(in srgb, var(--c) 18%, transparent), transparent 70%),
			var(--surface);
	}
	.hero-main {
		display: grid;
		gap: 12px;
		justify-items: start;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.side-white {
		background: #fff;
		color: #222;
		border: 1px solid var(--border);
	}
	.side-both {
		background: var(--surface-2);
		color: var(--text);
		border: 1px solid var(--border);
		font-weight: 800;
	}
	.side-black {
		background: #222;
		color: #fff;
	}
	.tagline {
		font-size: 1.15rem;
		font-weight: 650;
	}
	.desc {
		max-width: 70ch;
	}
	.cta {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 6px;
	}
	.hero-stats {
		display: flex;
		align-items: center;
		gap: 24px;
		justify-content: center;
	}
	.ring-pct {
		font-size: 1.5rem;
	}
	dl {
		margin: 0;
		display: grid;
		gap: 8px;
	}
	dl div {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		min-width: 140px;
	}
	dt {
		color: var(--muted);
		font-weight: 650;
	}
	dd {
		margin: 0;
		font-weight: 800;
	}
	@media (min-width: 900px) {
		.hero {
			grid-template-columns: 1fr auto;
			align-items: center;
		}
		.hero-stats {
			flex-direction: column;
		}
	}

	.layout {
		display: grid;
		gap: 20px;
		margin-top: 24px;
	}
	@media (min-width: 1100px) {
		.layout {
			grid-template-columns: 1fr 340px;
			align-items: start;
		}
		.side {
			position: sticky;
			top: 20px;
		}
	}
	.chapters {
		display: grid;
		gap: 14px;
	}
	.chapter {
		overflow: hidden;
	}
	.ch-head {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 18px 20px;
		background: none;
		border: 0;
		text-align: left;
		cursor: pointer;
	}
	.ch-num {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		flex: none;
		border-radius: 12px;
		background: color-mix(in srgb, var(--c) 18%, var(--surface));
		color: var(--c);
		font-weight: 850;
		font-size: 1.1rem;
	}
	.ch-text {
		flex: 1;
		display: grid;
		gap: 2px;
		min-width: 0;
	}
	.ch-text h2 {
		font-size: 1.08rem;
	}
	.ch-text .muted {
		font-size: 0.88rem;
	}
	.ch-count {
		font-weight: 800;
		font-size: 0.9rem;
		color: var(--muted);
	}
	.chev {
		transition: transform 0.2s;
		color: var(--muted);
	}
	.chev.open {
		transform: rotate(180deg);
	}
	.lines {
		list-style: none;
		margin: 0;
		padding: 0 12px 12px;
		display: grid;
		gap: 4px;
	}
	.line {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 8px;
		border-radius: 14px;
	}
	.line:hover {
		background: var(--surface-2);
	}
	.status {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		flex: none;
		border-radius: 50%;
		font-size: 0.9rem;
	}
	.status.new .ring-dot {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		border: 2.5px solid var(--surface-3);
	}
	.status.learned,
	.status.learning {
		background: var(--accent-soft);
		color: var(--accent-strong);
	}
	.status.mastered {
		background: var(--warn-soft);
	}
	.line-main {
		flex: 1;
		display: grid;
		min-width: 0;
	}
	.line-main strong {
		font-weight: 700;
	}
	.small {
		font-size: 0.82rem;
		display: flex;
		gap: 6px;
		align-items: center;
		flex-wrap: wrap;
	}
	.line-actions {
		display: flex;
		gap: 6px;
	}
	.line-actions .btn {
		min-height: 38px;
		padding: 0.4em 1em;
		font-size: 0.88rem;
	}
	@media (max-width: 560px) {
		.line {
			flex-wrap: wrap;
		}
		.line-main {
			flex-basis: calc(100% - 50px);
		}
		.line-actions {
			width: 100%;
			padding-left: 42px;
		}
		.line-actions .btn {
			flex: 1;
		}
	}
	.side {
		display: grid;
		gap: 16px;
	}
	.totals {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 6px 18px;
		color: var(--muted);
		font-weight: 600;
	}
	.totals strong {
		color: var(--text);
		font-size: 1.05rem;
	}
	.flow {
		list-style: none;
		margin: 0;
		padding: 0 20px 12px;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(118px, 1fr));
		gap: 8px;
	}
	.step {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 14px;
		border: 1.5px solid var(--border);
		background: var(--surface);
		height: 100%;
		transition:
			border-color 0.15s,
			transform 0.15s var(--ease);
	}
	.step:hover {
		border-color: var(--c);
		transform: translateY(-1px);
	}
	.step.next {
		border-color: var(--c);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 18%, transparent);
	}
	.step.done {
		background: var(--accent-soft);
		border-color: transparent;
	}
	.step-ico {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: var(--surface-2);
		font-weight: 800;
		font-size: 0.85rem;
		flex: none;
	}
	.step.done .step-ico {
		background: var(--accent);
		color: #fff;
	}
	.step.next .step-ico {
		background: var(--c);
		color: #fff;
	}
	.step-txt {
		display: grid;
		line-height: 1.2;
	}
	.step-txt span {
		font-size: 0.78rem;
		color: var(--muted);
		font-weight: 600;
	}
	.chip.danger {
		background: var(--danger-soft);
		color: var(--danger);
		font-size: 0.7rem;
		padding: 1px 7px;
	}
	.map-toggle {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: none;
		border: 0;
		padding: 0;
		cursor: pointer;
		color: inherit;
		width: 100%;
	}
	.map {
		max-height: 520px;
		overflow: auto;
		padding-right: 4px;
	}
	.side-card {
		padding: 18px;
		display: grid;
		gap: 12px;
	}
	.side-card h3 {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.sources {
		margin: 0;
		padding-left: 18px;
		display: grid;
		gap: 6px;
		font-size: 0.9rem;
	}
	.sources a,
	.tiny a {
		text-decoration: underline;
	}
	.tiny {
		font-size: 0.78rem;
	}
</style>
