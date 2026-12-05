<script lang="ts">
	import '#lib/styles/global.css';
	import '#lib/styles/training.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { href } from '#lib/paths';
	import Icon from '#lib/ui/Icon.svelte';
	import Logo from '#lib/ui/Logo.svelte';
	import Toasts from '#lib/ui/Toasts.svelte';
	import { applyTheme, settings } from '#lib/settings.svelte';
	import { dueLines, dueQuizzes, progress, streak } from '#lib/progress/store.svelte';
	import { levelInfo } from '#lib/progress/levels';

	let { children } = $props();

	const nav = [
		{ path: '/', label: 'Home', icon: 'home' },
		{ path: '/courses', label: 'Courses', icon: 'book' },
		{ path: '/review', label: 'Review', icon: 'repeat' },
		{ path: '/spar', label: 'Spar', icon: 'swords' },
		{ path: '/profile', label: 'Profile', icon: 'user' }
	];

	let mounted = $state(false);
	onMount(() => {
		mounted = true;
		applyTheme();
		const mq = matchMedia('(prefers-color-scheme: dark)');
		const fn = () => settings.theme === 'system' && applyTheme();
		mq.addEventListener('change', fn);
		if ('serviceWorker' in navigator && !import.meta.env.DEV) navigator.serviceWorker.register(href('/service-worker.js'), { type: 'module' }).catch(() => {});
		return () => mq.removeEventListener('change', fn);
	});

	const current = $derived(page.url.pathname);
	function active(path: string) {
		const p = href(path);
		if (path === '/spar' && current.startsWith(href('/practice'))) return true;
		return path === '/' ? current === p || current === p + '/' : current.startsWith(p);
	}
	// stats only on the client (progress lives in localStorage)
	const due = $derived(mounted ? dueLines().length + dueQuizzes().length : 0);
	const s = $derived(mounted ? streak() : 0);
	const lvl = $derived(levelInfo(mounted ? progress.xp : 0));
</script>

<a class="skip" href="#main">Skip to content</a>
<Toasts />

<div class="shell">
	<aside class="sidebar" aria-label="Main navigation">
		<a class="brand" href={href('/')}>
			<Logo />
			<span class="brand-name">OpenRep</span>
		</a>
		<nav>
			{#each nav as n (n.path)}
				<a href={href(n.path)} class:active={active(n.path)} aria-current={active(n.path) ? 'page' : undefined}>
					<Icon name={n.icon} />
					<span>{n.label}</span>
					{#if n.path === '/review' && due > 0}<span class="badge">{due}</span>{/if}
				</a>
			{/each}
		</nav>
		<div class="side-stats">
			<div class="stat" title="Day streak"><span class="flame" class:lit={s > 0}><Icon name="flame" size={18} /></span>{s}</div>
			<div class="stat" title="Level"><Icon name="bolt" size={18} />Lv {lvl.level}</div>
		</div>
	</aside>

	<header class="topbar">
		<a class="brand" href={href('/')}>
			<Logo />
			<span class="brand-name">OpenRep</span>
		</a>
		<div class="top-stats">
			<span class="pill" title="Day streak"><span class="flame" class:lit={s > 0}><Icon name="flame" size={16} /></span>{s}</span>
			<span class="pill" title="Level {lvl.level}"><Icon name="bolt" size={16} />{progress.xp && mounted ? progress.xp : 0}</span>
		</div>
	</header>

	<main id="main">
		{@render children()}
	</main>

	<nav class="tabbar" aria-label="Main navigation">
		{#each nav as n (n.path)}
			<a href={href(n.path)} class:active={active(n.path)} aria-current={active(n.path) ? 'page' : undefined}>
				<span class="ic">
					<Icon name={n.icon} />
					{#if n.path === '/review' && due > 0}<span class="dot">{due > 99 ? '99+' : due}</span>{/if}
				</span>
				<span>{n.label}</span>
			</a>
		{/each}
	</nav>
</div>

<style>
	.skip {
		position: absolute;
		left: -999px;
		top: 8px;
		z-index: 200;
		background: var(--accent);
		color: var(--accent-ink);
		padding: 8px 14px;
		border-radius: 8px;
	}
	.skip:focus {
		left: 8px;
	}
	.shell {
		min-height: 100dvh;
	}
	main {
		min-width: 0;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		font-weight: 850;
		font-size: 1.2rem;
		letter-spacing: -0.02em;
	}
	.flame {
		display: inline-flex;
		color: var(--muted);
	}
	.flame.lit {
		color: #f07b24;
	}

	/* ---- mobile ---- */
	.sidebar {
		display: none;
	}
	.topbar {
		position: sticky;
		top: 0;
		z-index: 20;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 16px;
		padding-top: max(10px, env(safe-area-inset-top));
		background: color-mix(in srgb, var(--bg) 85%, transparent);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
	}
	.top-stats {
		display: flex;
		gap: 8px;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 4px 10px;
		border-radius: 99px;
		background: var(--surface);
		border: 1px solid var(--border);
		font-weight: 750;
		font-size: 0.88rem;
	}
	.tabbar {
		position: fixed;
		z-index: 30;
		inset: auto 0 0 0;
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		height: calc(var(--nav-h) + var(--safe-b));
		padding-bottom: var(--safe-b);
		background: color-mix(in srgb, var(--surface) 92%, transparent);
		backdrop-filter: blur(14px);
		-webkit-backdrop-filter: blur(14px);
		border-top: 1px solid var(--border);
	}
	.tabbar a {
		display: grid;
		place-items: center;
		align-content: center;
		gap: 2px;
		font-size: 0.7rem;
		font-weight: 700;
		color: var(--muted);
	}
	.tabbar a.active {
		color: var(--accent);
	}
	.tabbar .ic {
		position: relative;
		display: grid;
		place-items: center;
		width: 52px;
		height: 30px;
		border-radius: 99px;
		transition: background 0.2s;
	}
	.tabbar a.active .ic {
		background: var(--accent-soft);
	}
	.dot {
		position: absolute;
		top: -4px;
		right: 4px;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		border-radius: 99px;
		background: var(--danger);
		color: #fff;
		font-size: 0.65rem;
		line-height: 18px;
		text-align: center;
	}

	@media (max-width: 899px) {
		:global(body[data-focus]) .tabbar,
		:global(body[data-focus]) .topbar {
			display: none;
		}
		:global(body[data-focus] .page) {
			padding-bottom: 16px;
		}
	}

	/* ---- desktop ---- */
	@media (min-width: 900px) {
		.shell {
			display: grid;
			grid-template-columns: 232px 1fr;
		}
		.topbar,
		.tabbar {
			display: none;
		}
		.sidebar {
			position: sticky;
			top: 0;
			height: 100dvh;
			display: flex;
			flex-direction: column;
			gap: 28px;
			padding: 24px 16px;
			border-right: 1px solid var(--border);
			background: var(--surface);
		}
		.sidebar .brand {
			padding: 0 8px;
		}
		.sidebar nav {
			display: grid;
			gap: 4px;
		}
		.sidebar nav a {
			display: flex;
			align-items: center;
			gap: 12px;
			padding: 11px 14px;
			border-radius: 14px;
			font-weight: 700;
			color: var(--muted);
			transition:
				background 0.15s,
				color 0.15s;
		}
		.sidebar nav a:hover {
			background: var(--surface-2);
			color: var(--text);
		}
		.sidebar nav a.active {
			background: var(--accent-soft);
			color: var(--accent-strong);
		}
		.badge {
			margin-left: auto;
			background: var(--danger);
			color: #fff;
			border-radius: 99px;
			font-size: 0.72rem;
			padding: 1px 8px;
		}
		.side-stats {
			margin-top: auto;
			display: flex;
			gap: 8px;
		}
		.stat {
			flex: 1;
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 6px;
			padding: 10px;
			border-radius: 14px;
			background: var(--surface-2);
			font-weight: 800;
		}
	}
	@media (min-width: 900px) and (max-width: 1100px) {
		.shell {
			grid-template-columns: 80px 1fr;
		}
		.sidebar {
			padding: 24px 10px;
			align-items: center;
		}
		.sidebar .brand-name,
		.sidebar nav a span:not(.badge),
		.side-stats {
			display: none;
		}
		.sidebar nav a {
			justify-content: center;
			position: relative;
		}
		.badge {
			position: absolute;
			top: 2px;
			right: 2px;
		}
	}
</style>
