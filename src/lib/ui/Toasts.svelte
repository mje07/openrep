<script lang="ts">
	import { toasts, dismiss } from './toast.svelte';
</script>

<div class="toasts" aria-live="polite">
	{#each toasts as t (t.id)}
		<button class="toast {t.kind}" onclick={() => dismiss(t.id)}>
			<span class="icon">{t.icon ?? (t.kind === 'level' ? '⬆️' : t.kind === 'error' ? '⚠️' : 'ℹ️')}</span>
			<span class="text">
				<small>{t.kind === 'achievement' ? 'Achievement unlocked' : t.kind === 'level' ? 'Level up' : ''}</small>
				<strong>{t.title}</strong>
				{#if t.body}<span>{t.body}</span>{/if}
			</span>
		</button>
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
		pointer-events: auto;
		display: flex;
		gap: 12px;
		align-items: center;
		text-align: left;
		padding: 12px 16px;
		border-radius: var(--radius);
		border: 1px solid var(--border);
		background: var(--surface);
		box-shadow: var(--shadow-l);
		cursor: pointer;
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
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-16px) scale(0.96);
		}
	}
</style>
