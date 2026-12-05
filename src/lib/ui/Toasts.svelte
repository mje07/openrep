<script lang="ts">
	import { toasts } from './toast.svelte';
	// Show at most two at once; the rest wait their turn (each auto-dismisses).
	const visible = $derived(toasts.slice(0, 2));
</script>

<!-- Toasts are purely informational and never take clicks, so they can't block the board. -->
<div class="toasts" aria-live="polite">
	{#each visible as t (t.id)}
		<div class="toast {t.kind}" role="status">
			<span class="icon">{t.icon ?? (t.kind === 'level' ? '⬆️' : t.kind === 'error' ? '⚠️' : 'ℹ️')}</span>
			<span class="text">
				<small>{t.kind === 'achievement' ? 'Achievement unlocked' : t.kind === 'level' ? 'Level up' : ''}</small>
				<strong>{t.title}</strong>
				{#if t.body}<span>{t.body}</span>{/if}
			</span>
		</div>
	{/each}
</div>
<style>
	.toasts {
		position: fixed;
		z-index: 100;
		top: max(12px, env(safe-area-inset-top));
		left: 50%;
		transform: translateX(-50%);
		display: grid;
		gap: 8px;
		width: min(420px, calc(100vw - 24px));
		pointer-events: none;
	}
	.toast {
		pointer-events: none;
		display: flex;
		gap: 12px;
		align-items: center;
		text-align: left;
		padding: 12px 16px;
		border-radius: var(--radius);
		border: 1px solid var(--border);
		background: var(--surface);
		box-shadow: var(--shadow-l);
		animation: drop 0.35s var(--ease);
	}
	.toast.achievement {
		border-color: color-mix(in srgb, var(--warn) 50%, var(--border));
	}
	.icon {
		font-size: 1.8rem;
	}
	.text {
		display: grid;
	}
	small {
		font-size: 0.7rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		font-weight: 800;
		color: var(--warn);
	}
	.text span {
		color: var(--muted);
		font-size: 0.88rem;
	}
	/* Wide screens: bottom-right, well away from the board */
	@media (min-width: 900px) {
		.toasts {
			top: auto;
			bottom: 24px;
			left: auto;
			right: 24px;
			transform: none;
			width: 360px;
		}
	}
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-16px) scale(0.96);
		}
	}
</style>
