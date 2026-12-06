<script lang="ts">
	import { onMount } from 'svelte';
	import { courses, courseSummary, loadCourse } from '#lib/content';
	import { nextStep, STEP_VERB } from '#lib/progress/flow';
	import type { Course, CourseSummary } from '#lib/types';
	import { href } from '#lib/paths';
	import { progress, dueLines, dueQuizzes, streak, courseStats, today, learnedLines } from '#lib/progress/store.svelte';
	import { settings } from '#lib/settings.svelte';
	import { levelInfo, levelTitle } from '#lib/progress/levels';
	import CourseCard from '#lib/ui/CourseCard.svelte';
	import ProgressRing from '#lib/ui/ProgressRing.svelte';
	import MiniBoard from '#lib/board/MiniBoard.svelte';
	import Icon from '#lib/ui/Icon.svelte';

	let mounted = $state(false);
	onMount(() => (mounted = true));

	const due = $derived(mounted ? [...dueLines(), ...dueQuizzes()] : []);
	const s = $derived(mounted ? streak() : 0);
	const todayXp = $derived(mounted ? (progress.days[today()] ?? 0) : 0);
	const lvl = $derived(levelInfo(mounted ? progress.xp : 0));
	const repertoire = $derived(mounted ? (settings.profile?.repertoire ?? []).map((s) => courseSummary(s)).filter((c) => !!c) : []);
	const started = $derived(mounted ? courses.filter((c) => courseStats(c.slug).learned > 0 && !repertoire.includes(c)) : []);
	const fresh = $derived(mounted ? !settings.profile && learnedLines().length === 0 && Object.keys(progress.studies).length === 0 : true);

	// full course data for the repertoire, to work out each course's next step
	let loaded: Record<string, Course> = $state({});
	$effect(() => {
		for (const c of repertoire) if (!loaded[c.slug]) loadCourse(c.slug).then((full) => full && (loaded[c.slug] = full));
	});
	const roleOf = (c: CourseSummary) => (c.mixed ? 'Skills' : c.side === 'white' ? 'As White' : c.against === 'd4' ? 'Against 1.d4' : 'Against 1.e4');
	const last = $derived(mounted && progress.last ? { ...progress.last, course: courseSummary(progress.last.course) } : null);

	// Week activity strip
	const week = $derived.by(() => {
		const out: { label: string; xp: number; isToday: boolean }[] = [];
		const d = new Date();
		d.setDate(d.getDate() - 6);
		for (let i = 0; i < 7; i++) {
			out.push({ label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), xp: mounted ? (progress.days[today(d)] ?? 0) : 0, isToday: i === 6 });
			d.setDate(d.getDate() + 1);
		}
		return out;
	});
	const greeting = (() => {
		const h = new Date().getHours();
		return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
	})();
	const heroFen = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
</script>

<svelte:head><title>OpenRep: learn chess openings for free</title></svelte:head>

<div class="page">
	{#if fresh}
		<section class="hero card">
			<div class="hero-text">
				<span class="chip accent">Free & open source</span>
				<h1>Learn chess openings the way they stick.</h1>
				<p class="lead">
					Narrated studies show you the ideas. Every move is explained, quizzes check you understood, and drills plus spaced
					repetition make it stick. Then spar against a bot that plays your lines.
				</p>
				<div class="cta">
					<a class="btn primary lg" href={href('/welcome')}>Build my repertoire <Icon name="play" size={18} /></a>
					<a class="btn lg" href={href('/courses')}>Browse courses</a>
				</div>
				<ul class="features">
					<li><span>🎬</span> Studies: narrated walkthroughs</li>
					<li><span>📖</span> Learn: every move explained</li>
					<li><span>🧩</span> Quizzes: find the move</li>
					<li><span>🧠</span> Drills + spaced repetition</li>
					<li><span>🥊</span> Spar a bot that knows your lines</li>
					<li><span>✅</span> Every line checked by Stockfish</li>
				</ul>
			</div>
			<div class="hero-board">
				<MiniBoard fen={heroFen} />
			</div>
		</section>
	{:else}
		<header class="greet">
			<div>
				<p class="muted">{greeting}!</p>
				<h1>Ready to train?</h1>
			</div>
		</header>

		<section class="dash">
			<div class="card tile review-tile" class:has-due={due.length > 0}>
				<div class="tile-head"><Icon name="repeat" /><h2>Reviews</h2></div>
				{#if due.length > 0}
					<p class="big">{due.length}</p>
					<p class="muted">{due.length === 1 ? 'item is' : 'items are'} ready for review</p>
					<a class="btn primary lg" href={href('/review')}>Start review</a>
				{:else}
					<p class="big">0</p>
					<p class="muted">All caught up! Learn something new or shuffle-drill your lines.</p>
					<a class="btn lg" href={href('/review?mode=shuffle')}><Icon name="shuffle" size={18} /> Drill Shuffle</a>
				{/if}
			</div>

			<div class="card tile">
				<div class="tile-head"><Icon name="flame" /><h2>Daily goal</h2></div>
				<div class="goal">
					<ProgressRing value={todayXp / settings.dailyGoal} size={88} stroke={9} color="#f07b24" label="Daily goal progress">
						<span class="ring-num">{todayXp}<small>/{settings.dailyGoal}</small></span>
					</ProgressRing>
					<div>
						<p class="streak"><strong>{s}</strong> day streak</p>
						<div class="week" aria-label="XP over the last 7 days">
							{#each week as d, i (i)}
								<div class="day" class:today={d.isToday} class:hit={d.xp > 0}>
									<span class="dot-day"></span>
									<small>{d.label}</small>
								</div>
							{/each}
						</div>
					</div>
				</div>
			</div>

			<div class="card tile">
				<div class="tile-head"><Icon name="bolt" /><h2>Level {lvl.level}</h2></div>
				<p class="muted">{levelTitle(lvl.level)}</p>
				<div class="xpbar"><div style="width:{lvl.pct * 100}%"></div></div>
				<p class="small muted">{lvl.into} / {lvl.span} XP to level {lvl.level + 1}</p>
				<a class="link" href={href('/profile')}>Achievements →</a>
			</div>
		</section>

		{#if repertoire.length}
			<section class="section">
				<div class="section-head">
					<h2>My repertoire</h2>
					<a class="link" href={href('/welcome')}>Edit →</a>
				</div>
				<div class="rep">
					{#each repertoire as c (c.slug)}
						{@const st = courseStats(c.slug)}
						{@const nx = loaded[c.slug] ? (progress.xp, nextStep(loaded[c.slug])) : undefined}
						<article class="rep-card card" style="--c:{c.accent}">
							<a class="rep-top" href={href(`/courses/${c.slug}`)}>
								<div class="rep-board"><MiniBoard fen={c.previewFen} orientation={c.side} /></div>
								<div class="rep-info">
									<span class="chip">{roleOf(c)}</span>
									<h3>{c.title}</h3>
									<div class="xpbar"><div style="width:{st.pct * 100}%"></div></div>
									<p class="small muted">{st.learned}/{st.total} lines{st.due ? ` · ${st.due} due` : ''}</p>
								</div>
							</a>
							<div class="rep-actions">
								{#if nx}
									<a class="btn primary grow" href={nx.step.href}><Icon name="play" size={16} /> {STEP_VERB[nx.step.kind]}</a>
								{:else if loaded[c.slug]}
									<span class="chip accent grow">Course complete 🎉</span>
								{/if}
								<a class="btn icon" href={href(`/spar?course=${c.slug}`)} aria-label="Spar {c.title}" title="Spar"><Icon name="swords" size={18} /></a>
							</div>
						</article>
					{/each}
				</div>
			</section>
		{:else if !fresh}
			<a class="card nudge" href={href('/welcome')}>
				<span class="nudge-ico"><Icon name="sparkle" size={22} /></span>
				<span><strong>Build your repertoire.</strong> Answer three questions and get a complete set of openings for White and Black.</span>
				<Icon name="back" size={18} />
			</a>
		{/if}

		{#if last?.course}
			<a class="card continue" href={href(`/courses/${last.course.slug}/${last.variation}/${last.mode}`)} style="--c:{last.course.accent}">
				<div class="cont-board"><MiniBoard fen={last.course.previewFen} orientation={last.course.side} /></div>
				<div>
					<p class="muted small">Continue where you left off</p>
					<h3>{last.course.title}</h3>
					<p class="small">{last.mode === 'learn' ? 'Learning' : 'Drilling'} · {last.variation.replace(/-/g, ' ')}</p>
				</div>
				<span class="btn primary icon" aria-hidden="true"><Icon name="play" size={18} /></span>
			</a>
		{/if}

		{#if started.length}
			<section class="section">
				<h2>Your courses</h2>
				<div class="grid">
					{#each started as c (c.slug)}<CourseCard course={c} stats={courseStats(c.slug)} />{/each}
				</div>
			</section>
		{/if}
	{/if}

	<section class="section">
		<div class="section-head">
			<h2>{fresh ? 'Pick your first opening' : 'Explore more courses'}</h2>
			<a class="link" href={href('/courses')}>See all →</a>
		</div>
		<div class="grid">
			{#each courses.filter((c) => !started.includes(c) && !repertoire.includes(c)).slice(0, fresh ? 8 : 4) as c (c.slug)}<CourseCard course={c} />{/each}
		</div>
	</section>
</div>

<style>
	.hero {
		display: grid;
		gap: 24px;
		padding: clamp(20px, 4vw, 48px);
		overflow: hidden;
		background:
			radial-gradient(1200px 400px at 100% 0%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 60%),
			var(--surface);
	}
	.hero-text {
		display: grid;
		gap: 16px;
		align-content: center;
		justify-items: start;
	}
	.lead {
		font-size: clamp(1rem, 0.95rem + 0.3vw, 1.2rem);
		color: var(--muted);
		max-width: 56ch;
	}
	.cta {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.features {
		list-style: none;
		padding: 0;
		margin: 8px 0 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 8px 20px;
		width: 100%;
		font-weight: 650;
		font-size: 0.95rem;
	}
	.features span {
		margin-right: 6px;
	}
	.hero-board {
		max-width: 380px;
		width: 100%;
		justify-self: center;
		transform: rotate(-3deg);
		filter: drop-shadow(0 20px 40px rgb(0 0 0 / 18%));
	}
	@media (min-width: 900px) {
		.hero {
			grid-template-columns: 1.3fr 1fr;
		}
	}

	.greet {
		margin-bottom: 20px;
	}
	.dash {
		display: grid;
		gap: 16px;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
	}
	.tile {
		padding: 20px;
		display: grid;
		gap: 8px;
		align-content: start;
		justify-items: start;
	}
	.tile-head {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--muted);
	}
	.tile-head h2 {
		font-size: 1rem;
		color: var(--text);
	}
	.big {
		font-size: 3rem;
		font-weight: 850;
		line-height: 1;
	}
	.review-tile.has-due {
		background: linear-gradient(160deg, var(--accent-soft), var(--surface) 70%);
		border-color: color-mix(in srgb, var(--accent) 35%, var(--border));
	}
	.goal {
		display: flex;
		gap: 18px;
		align-items: center;
	}
	.ring-num {
		font-size: 1.15rem;
	}
	.ring-num small {
		font-size: 0.7rem;
		color: var(--muted);
	}
	.streak strong {
		font-size: 1.4rem;
	}
	.week {
		display: flex;
		gap: 6px;
		margin-top: 6px;
	}
	.day {
		display: grid;
		justify-items: center;
		gap: 2px;
	}
	.dot-day {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--surface-3);
	}
	.day.hit .dot-day {
		background: #f07b24;
	}
	.day.today .dot-day {
		outline: 2px solid var(--text);
		outline-offset: 1px;
	}
	.day small {
		font-size: 0.65rem;
		color: var(--muted);
		font-weight: 700;
	}
	.xpbar {
		width: 100%;
		height: 12px;
		background: var(--surface-3);
		border-radius: 99px;
		overflow: hidden;
	}
	.xpbar div {
		height: 100%;
		background: linear-gradient(90deg, var(--accent), #6fd3a5);
		border-radius: inherit;
	}
	.small {
		font-size: 0.85rem;
	}
	.link {
		font-weight: 750;
		color: var(--accent-strong);
	}
	.continue {
		margin-top: 16px;
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 14px 18px 14px 14px;
		transition: transform 0.2s var(--ease);
	}
	.continue:hover {
		transform: translateY(-2px);
	}
	.continue > div:nth-child(2) {
		flex: 1;
		min-width: 0;
		text-transform: none;
	}
	.continue p.small:last-child {
		text-transform: capitalize;
	}
	.cont-board {
		width: 64px;
		flex: none;
	}
	.section {
		margin-top: 36px;
	}
	.section > h2,
	.section-head {
		margin-bottom: 16px;
	}
	.section-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}
	.grid {
		display: grid;
		gap: 18px;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
	}
	.rep {
		display: grid;
		gap: 14px;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
	}
	.rep-card {
		display: grid;
		gap: 12px;
		padding: 14px;
		border-top: 4px solid var(--c);
	}
	.rep-top {
		display: flex;
		gap: 14px;
		align-items: center;
		color: inherit;
	}
	.rep-board {
		width: 108px;
		flex: none;
	}
	.rep-info {
		display: grid;
		gap: 6px;
		justify-items: start;
		min-width: 0;
		flex: 1;
	}
	.rep-info h3 {
		font-size: 1.1rem;
	}
	.rep-info .xpbar {
		height: 8px;
	}
	.rep-info .xpbar div {
		background: var(--c);
	}
	.rep-actions {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.rep-actions .grow {
		flex: 1;
		justify-content: center;
	}
	.nudge {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 16px 18px;
		margin-top: 18px;
		color: inherit;
		border: 1.5px dashed color-mix(in srgb, var(--accent) 50%, var(--border));
	}
	.nudge :global(svg:last-child) {
		transform: rotate(180deg);
		flex: none;
		color: var(--muted);
	}
	.nudge-ico {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 12px;
		background: var(--accent-soft);
		color: var(--accent-strong);
		flex: none;
	}
</style>
