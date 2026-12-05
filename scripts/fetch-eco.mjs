// Downloads the Lichess chess-openings dataset (CC0) used to label positions with opening names.
// https://github.com/lichess-org/chess-openings
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(import.meta.dirname, '..', 'content', 'eco');
fs.mkdirSync(dir, { recursive: true });
for (const f of ['a', 'b', 'c', 'd', 'e']) {
	const url = `https://raw.githubusercontent.com/lichess-org/chess-openings/master/${f}.tsv`;
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
	fs.writeFileSync(path.join(dir, `${f}.tsv`), await res.text());
	console.log(`saved ${f}.tsv`);
}
