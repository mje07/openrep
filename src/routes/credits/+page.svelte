<script lang="ts">
	import { courses } from '#lib/content';
	import { href } from '#lib/paths';
</script>

<svelte:head><title>Credits & licences · OpenRep</title></svelte:head>

<div class="page narrow">
	<h1>Credits & licences</h1>
	<p class="lead muted">OpenRep is free and open source, built on the shoulders of these generous projects and communities.</p>

	<section class="card pad">
		<h2>Course content</h2>
		<p>
			All move explanations are original writing, licensed under
			<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>. Lines were cross-checked against
			the <a href="https://en.wikibooks.org/wiki/Chess_Opening_Theory" target="_blank" rel="noopener">Wikibooks Chess Opening Theory</a> book (CC BY-SA 4.0)
			and the Lichess masters database. Opening names come from the
			<a href="https://github.com/lichess-org/chess-openings" target="_blank" rel="noopener">lichess-org/chess-openings</a> dataset (CC0).
		</p>
		<p>
			Video lessons are embedded from YouTube and remain the property of their creators. Nothing loads from YouTube until you press play,
			and no transcript text is reproduced here.
		</p>
		<h3>Per-course sources</h3>
		<ul>
			{#each courses as c (c.slug)}
				<li>
					<a href={href(`/courses/${c.slug}`)}><strong>{c.title}</strong></a>:
					{#each c.sources as s, i (s.url)}{i ? ', ' : ''}<a href={s.url} target="_blank" rel="noopener">{s.title}</a> ({s.license}){/each}
				</li>
			{/each}
		</ul>
	</section>

	<section class="card pad">
		<h2>Software</h2>
		<ul>
			<li><a href="https://github.com/lichess-org/chessground" target="_blank" rel="noopener">Chessground</a>: the board UI from Lichess (GPL-3.0)</li>
			<li><a href="https://github.com/jhlywa/chess.js" target="_blank" rel="noopener">chess.js</a>: move generation and validation (BSD-2-Clause)</li>
			<li><a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noopener">Stockfish.js</a> / <a href="https://stockfishchess.org" target="_blank" rel="noopener">Stockfish</a>: chess engine (GPL-3.0)</li>
			<li><a href="https://www.maiachess.com" target="_blank" rel="noopener">Maia Chess</a> (CSSLab, University of Toronto; models GPL-3.0) run with <a href="https://lczero.org" target="_blank" rel="noopener">Lc0</a>: used while writing courses to find the moves club players actually play. Percentages shown in lessons are Maia estimates, not counted games. Neither is shipped with the site.</li>
			<li><a href="https://github.com/open-spaced-repetition/ts-fsrs" target="_blank" rel="noopener">ts-fsrs</a>: the FSRS spaced-repetition scheduler (MIT)</li>
			<li><a href="https://svelte.dev" target="_blank" rel="noopener">Svelte & SvelteKit</a> (MIT)</li>
			<li>Piece set "cburnett" by Colin M.L. Burnett (GPL-2.0+ / CC BY-SA 3.0), via Chessground</li>
			<li><a href="https://fonts.google.com/specimen/Figtree" target="_blank" rel="noopener">Figtree</a> typeface (OFL-1.1)</li>
			<li>Opening statistics: <a href="https://lichess.org" target="_blank" rel="noopener">Lichess opening explorer</a></li>
		</ul>
		<p class="muted">OpenRep's source code is licensed GPL-3.0-or-later. Inspired by modern opening trainers; not affiliated with any of them.</p>
	</section>
</div>

<style>
	.narrow {
		max-width: 820px;
		display: grid;
		gap: 18px;
	}
	.lead {
		font-size: 1.1rem;
	}
	.pad {
		padding: clamp(18px, 3vw, 28px);
		display: grid;
		gap: 12px;
	}
	a {
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	ul {
		margin: 0;
		padding-left: 20px;
		display: grid;
		gap: 6px;
	}
</style>
