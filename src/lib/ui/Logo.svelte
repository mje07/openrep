<script lang="ts">
	let { size = 36 }: { size?: number } = $props();
</script>

<span class="logo" style="--s:{size}px" aria-hidden="true"><span class="cg-wrap"><piece class="knight white"></piece></span></span>

<style>
	.logo {
		display: grid;
		place-items: center;
		width: var(--s);
		height: var(--s);
		border-radius: calc(var(--s) * 0.3);
		background: var(--accent);
		box-shadow: 0 3px 0 var(--accent-strong);
		flex: none;
	}
	.cg-wrap {
		position: relative;
		width: 78%;
		height: 78%;
	}
	.cg-wrap :global(piece) {
		width: 100%;
		height: 100%;
	}
</style>
