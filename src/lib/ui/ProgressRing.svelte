<script lang="ts">
	let { value, size = 56, stroke = 6, color = 'var(--accent)', label, children }: { value: number; size?: number; stroke?: number; color?: string; label?: string; children?: import('svelte').Snippet } = $props();
	const r = $derived((size - stroke) / 2);
	const c = $derived(2 * Math.PI * r);
</script>

<div class="ring" style="width:{size}px;height:{size}px" role="img" aria-label={label ?? `${Math.round(value * 100)}%`}>
	<svg width={size} height={size} viewBox="0 0 {size} {size}">
		<circle cx={size / 2} cy={size / 2} {r} fill="none" stroke="var(--surface-3)" stroke-width={stroke} />
		<circle
			cx={size / 2}
			cy={size / 2}
			{r}
			fill="none"
			stroke={color}
			stroke-width={stroke}
			stroke-linecap="round"
			stroke-dasharray={c}
			stroke-dashoffset={c * (1 - Math.min(1, Math.max(0, value)))}
			transform="rotate(-90 {size / 2} {size / 2})"
		/>
	</svg>
	<span class="inner">{@render children?.()}</span>
</div>

<style>
	.ring {
		position: relative;
		display: grid;
		place-items: center;
		flex: none;
	}
	svg {
		position: absolute;
		inset: 0;
	}
	circle:last-child {
		transition: stroke-dashoffset 0.6s var(--ease);
	}
	.inner {
		position: relative;
		font-weight: 800;
		font-size: 0.8rem;
	}
</style>
