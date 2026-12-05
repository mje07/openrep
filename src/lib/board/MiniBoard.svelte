<script lang="ts">
	// Static, lightweight board for previews (no chessground instance).
	let { fen, orientation = 'white' }: { fen: string; orientation?: 'white' | 'black' } = $props();
	const roles: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
	const pieces = $derived.by(() => {
		const out: { role: string; color: string; x: number; y: number }[] = [];
		fen.split(' ')[0]
			.split('/')
			.forEach((row, r) => {
				let f = 0;
				for (const ch of row) {
					if (/\d/.test(ch)) f += +ch;
					else {
						const x = orientation === 'white' ? f : 7 - f;
						const y = orientation === 'white' ? r : 7 - r;
						out.push({ role: roles[ch.toLowerCase()], color: ch === ch.toUpperCase() ? 'white' : 'black', x, y });
						f++;
					}
				}
			});
		return out;
	});
</script>

<div class="cg-wrap mini" aria-hidden="true">
	<cg-board>
		{#each pieces as p, i (i)}
			<piece class="{p.role} {p.color}" style="transform: translate({p.x * 100}%, {p.y * 100}%)"></piece>
		{/each}
	</cg-board>
</div>

<style>
	.mini {
		position: relative;
		width: 100%;
		aspect-ratio: 1;
		border-radius: 10px;
		overflow: hidden;
	}
	.mini cg-board {
		position: absolute;
		inset: 0;
		cursor: default;
	}
</style>
