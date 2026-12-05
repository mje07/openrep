<script lang="ts">
	// Opening statistics from the Lichess opening explorer (masters + lichess games).
	// The public endpoint may require a Lichess login token; failures fall back to a link.
	interface Row {
		san: string;
		white: number;
		draws: number;
		black: number;
	}
	let { fen }: { fen: string } = $props();
	let db: 'masters' | 'lichess' = $state('masters');
	let rows: Row[] = $state([]);
	let total = $state(0);
	let status: 'loading' | 'ok' | 'error' = $state('loading');
	const cache = new Map<string, { rows: Row[]; total: number }>();

	$effect(() => {
		const key = db + '|' + fen;
		if (cache.has(key)) {
			({ rows, total } = cache.get(key)!);
			status = 'ok';
			return;
		}
		status = 'loading';
		const ctrl = new AbortController();
		const url =
			db === 'masters'
				? `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&moves=8&topGames=0`
				: `https://explorer.lichess.ovh/lichess?fen=${encodeURIComponent(fen)}&moves=8&topGames=0&recentGames=0&speeds=blitz,rapid,classical&ratings=1600,1800,2000,2200`;
		const t = setTimeout(() => {
			fetch(url, { signal: ctrl.signal })
				.then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
				.then((d) => {
					const data = { rows: d.moves as Row[], total: d.white + d.draws + d.black };
					cache.set(key, data);
					({ rows, total } = data);
					status = 'ok';
				})
				.catch((e) => {
					if (e?.name !== 'AbortError') status = 'error';
				});
		}, 250);
		return () => {
			clearTimeout(t);
			ctrl.abort();
		};
	});

	const pct = (n: number, t: number) => (t ? Math.round((n / t) * 100) : 0);
	const fmt = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n));
	const lichessUrl = $derived(`https://lichess.org/analysis/standard/${fen.replace(/ /g, '_')}#explorer`);
</script>

<div class="explorer">
	<div class="seg" role="radiogroup" aria-label="Database">
		<button role="radio" aria-checked={db === 'masters'} class:on={db === 'masters'} onclick={() => (db = 'masters')}>Masters</button>
		<button role="radio" aria-checked={db === 'lichess'} class:on={db === 'lichess'} onclick={() => (db = 'lichess')}>Club players</button>
	</div>
	{#if status === 'loading'}
		<div class="skeleton">{#each Array(5) as _, i (i)}<div></div>{/each}</div>
	{:else if status === 'error'}
		<p class="muted">The explorer couldn't be reached (you may be offline, or Lichess may require a login for its API).</p>
		<a class="btn" href={lichessUrl} target="_blank" rel="noopener">Open this position on Lichess ↗</a>
	{:else if rows.length === 0}
		<p class="muted">No games in this database reach this position.</p>
	{:else}
		<p class="muted small">{fmt(total)} games</p>
		<table>
			<tbody>
				{#each rows as r (r.san)}
					{@const t = r.white + r.draws + r.black}
					<tr>
						<th scope="row">{r.san}</th>
						<td class="n">{pct(t, total)}%</td>
						<td class="wdl">
							<div class="wdl-bar" title="White {pct(r.white, t)}% · Draw {pct(r.draws, t)}% · Black {pct(r.black, t)}%">
								<span class="w" style="flex:{r.white}">{pct(r.white, t) > 14 ? pct(r.white, t) + '%' : ''}</span>
								<span class="d" style="flex:{r.draws}">{pct(r.draws, t) > 14 ? pct(r.draws, t) + '%' : ''}</span>
								<span class="b" style="flex:{r.black}">{pct(r.black, t) > 14 ? pct(r.black, t) + '%' : ''}</span>
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p class="muted tiny">Data: <a href={lichessUrl} target="_blank" rel="noopener">Lichess opening explorer</a></p>
	{/if}
</div>

<style>
	.explorer {
		display: grid;
		gap: 12px;
	}
	.seg {
		display: inline-flex;
		background: var(--surface-2);
		border-radius: 99px;
		padding: 3px;
		justify-self: start;
	}
	.seg button {
		border: 0;
		background: none;
		padding: 6px 14px;
		border-radius: 99px;
		font-weight: 700;
		font-size: 0.85rem;
		cursor: pointer;
		color: var(--muted);
	}
	.seg button.on {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}
	th {
		text-align: left;
		font-weight: 750;
		padding: 6px 4px;
		width: 56px;
	}
	td.n {
		color: var(--muted);
		width: 44px;
		font-variant-numeric: tabular-nums;
	}
	.wdl-bar {
		display: flex;
		height: 20px;
		border-radius: 6px;
		overflow: hidden;
		font-size: 0.7rem;
		font-weight: 700;
		line-height: 20px;
	}
	.wdl-bar span {
		text-align: center;
		min-width: 2px;
	}
	.w {
		background: #f4f1ea;
		color: #333;
	}
	.d {
		background: #a7a199;
		color: #fff;
	}
	.b {
		background: #3a3632;
		color: #eee;
	}
	.small {
		font-size: 0.85rem;
	}
	.tiny {
		font-size: 0.75rem;
	}
	.tiny a {
		text-decoration: underline;
	}
	.skeleton {
		display: grid;
		gap: 8px;
	}
	.skeleton div {
		height: 22px;
		border-radius: 6px;
		background: linear-gradient(90deg, var(--surface-2), var(--surface-3), var(--surface-2));
		background-size: 200% 100%;
		animation: shimmer 1.2s infinite linear;
	}
	@keyframes shimmer {
		to {
			background-position: -200% 0;
		}
	}
</style>
