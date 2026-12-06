// Print the [Maia "..."] header for draft lines: Maia's probability of the first move tagged "?" or "??".
//   node scripts/maia-freq.mjs drafts.txt       (lines like "id: 1. e4 e5 2. Nf3 f6? 3. Nxe5")
import fs from 'node:fs';
import { Chess } from 'chess.js';
import { Maia, MAIA_ELOS } from './maia.mjs';

const maias = Object.fromEntries(MAIA_ELOS.map((e) => [e, new Maia(e)]));
for (const raw of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
	const t = raw.trim();
	if (!t || t.startsWith('#')) continue;
	const id = t.slice(0, t.indexOf(':'));
	const c = new Chess();
	let header = null;
	for (const tok of t.slice(t.indexOf(':') + 1).split(/\s+/).filter((x) => x && !/^\d+\.+$/.test(x)).map((x) => x.replace(/^\d+\.+/, ''))) {
		const san = tok.replace(/[?!]+$/, '');
		if (/\?$/.test(tok) && !/!\?$/.test(tok)) {
			const fen = c.fen();
			const mv = new Chess(fen).move(san);
			const uci = mv.from + mv.to + (mv.promotion ?? '');
			const parts = [];
			for (const e of MAIA_ELOS) parts.push(`${e}=${(Math.round(((await maias[e].policy(fen))[uci] ?? 0) * 1000) / 1000).toString()}`);
			header = `[Maia "${parts.join(',')}"]`;
			break;
		}
		c.move(san);
	}
	console.log(`${id.padEnd(16)} ${header ?? '(no ? move)'}`);
}
for (const m of Object.values(maias)) m.quit();
