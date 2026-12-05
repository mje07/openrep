<script lang="ts">
	import { page } from '$app/state';
	import { href } from '#lib/paths';
</script>

<div class="page err">
	<div class="big">♟</div>
	<h1>{page.status === 404 ? 'Page not found' : 'Something went wrong'}</h1>
	<p class="muted">{page.status === 404 ? "That square is empty. The page you're looking for doesn't exist." : page.error?.message}</p>
	<a class="btn primary lg" href={href('/')}>Back to home</a>
</div>

<style>
	.err {
		text-align: center;
		display: grid;
		gap: 14px;
		justify-items: center;
		padding-top: 12vh;
	}
	.big {
		font-size: 4rem;
	}
</style>
