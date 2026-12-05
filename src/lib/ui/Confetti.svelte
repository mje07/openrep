<script lang="ts">
	// Lightweight CSS confetti burst. Hidden for reduced-motion users.
	const colors = ['#2f9e6e', '#f2b14d', '#3a7bd5', '#df4f3a', '#9b5de5', '#f15bb5'];
	const pieces = Array.from({ length: 28 }, (_, i) => ({
		x: Math.random() * 100,
		d: 0.6 + Math.random() * 0.7,
		delay: Math.random() * 0.2,
		r: Math.random() * 360,
		c: colors[i % colors.length],
		dx: (Math.random() - 0.5) * 120
	}));
</script>

<div class="confetti" aria-hidden="true">
	{#each pieces as p, i (i)}
		<i style="left:{p.x}%; background:{p.c}; --d:{p.d}s; --delay:{p.delay}s; --r:{p.r}deg; --dx:{p.dx}px"></i>
	{/each}
</div>

<style>
	.confetti {
		position: absolute;
		inset: -20px 0 auto;
		height: 0;
		pointer-events: none;
		overflow: visible;
	}
	i {
		position: absolute;
		top: 0;
		width: 8px;
		height: 12px;
		border-radius: 2px;
		opacity: 0;
		animation: fall var(--d) var(--delay) cubic-bezier(0.2, 0.6, 0.4, 1) forwards;
	}
	@keyframes fall {
		0% {
			opacity: 1;
			transform: translate(0, 0) rotate(0);
		}
		100% {
			opacity: 0;
			transform: translate(var(--dx), 220px) rotate(var(--r));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.confetti {
			display: none;
		}
	}
</style>
