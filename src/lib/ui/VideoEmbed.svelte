<script lang="ts">
	// Privacy-friendly YouTube embed: nothing loads from YouTube until the user clicks.
	let { id, title, start = 0 }: { id: string; title: string; start?: number } = $props();
	let active = $state(false);
</script>

<div class="video">
	{#if active}
		<iframe
			src="https://www.youtube-nocookie.com/embed/{id}?autoplay=1&rel=0&start={start}"
			{title}
			allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
			allowfullscreen
		></iframe>
	{:else}
		<button class="poster" onclick={() => (active = true)} aria-label="Play video: {title}">
			<img src="https://i.ytimg.com/vi/{id}/hqdefault.jpg" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
			<span class="play" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28"><path d="M8 5v14l11-7z" fill="currentColor" /></svg></span>
			<span class="title">{title}</span>
		</button>
	{/if}
</div>

<style>
	.video {
		position: relative;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius);
		overflow: hidden;
		background: #000;
	}
	iframe,
	.poster,
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
	}
	.poster {
		padding: 0;
		cursor: pointer;
		background: #111;
	}
	img {
		object-fit: cover;
		opacity: 0.85;
		transition:
			opacity 0.2s,
			transform 0.4s var(--ease);
	}
	.poster:hover img {
		opacity: 1;
		transform: scale(1.03);
	}
	.play {
		position: absolute;
		left: 50%;
		top: 50%;
		translate: -50% -50%;
		display: grid;
		place-items: center;
		width: 64px;
		height: 64px;
		border-radius: 50%;
		background: rgb(255 255 255 / 92%);
		color: #111;
		box-shadow: 0 8px 24px rgb(0 0 0 / 35%);
	}
	.title {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		padding: 28px 14px 12px;
		text-align: left;
		color: #fff;
		font-weight: 700;
		font-size: 0.9rem;
		background: linear-gradient(transparent, rgb(0 0 0 / 75%));
	}
</style>
