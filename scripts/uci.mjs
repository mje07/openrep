// Stockfish over UCI for build scripts: runs the bundled lite WASM build (static/engine) in Node.
// The build is an Emscripten script that must load as CommonJS, so it is copied to a cache folder as .cjs.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

/** Parse a UCI score into centipawns for the side to move (mate scores become ±10000-ish). */
function parseScore(l) {
	const cp = l.match(/ score cp (-?\d+)/);
	if (cp) return Number(cp[1]);
	const mate = l.match(/ score mate (-?\d+)/);
	if (mate) return Number(mate[1]) > 0 ? 10000 - Number(mate[1]) * 10 : -10000 - Number(mate[1]) * 10;
	return null;
}

export class Uci {
	constructor() {
		const dir = path.join(ROOT, 'node_modules', '.cache', 'openrep-sf');
		fs.mkdirSync(dir, { recursive: true });
		const js = path.join(dir, 'stockfish-19-lite-single.cjs');
		fs.copyFileSync(path.join(ROOT, 'static', 'engine', 'stockfish-19-lite-single.js'), js);
		fs.copyFileSync(path.join(ROOT, 'static', 'engine', 'stockfish-19-lite-single.wasm'), path.join(dir, 'stockfish-19-lite-single.wasm'));
		this.p = spawn(process.execPath, [js], { stdio: ['pipe', 'pipe', 'inherit'] });
		this.buf = '';
		this.waiters = [];
		this.p.stdout.on('data', (d) => {
			this.buf += d.toString();
			let i;
			while ((i = this.buf.indexOf('\n')) >= 0) {
				const line = this.buf.slice(0, i).trim();
				this.buf = this.buf.slice(i + 1);
				for (const w of [...this.waiters]) w(line);
			}
		});
		this.ready = this.#init();
	}
	send(c) {
		this.p.stdin.write(c + '\n');
	}
	#until(pred, onLine) {
		return new Promise((res) => {
			const w = (l) => {
				onLine?.(l);
				if (pred(l)) {
					this.waiters.splice(this.waiters.indexOf(w), 1);
					res(l);
				}
			};
			this.waiters.push(w);
		});
	}
	async #init() {
		const ok = this.#until((l) => l === 'uciok');
		this.send('uci');
		await ok;
		this.send('setoption name Hash value 64');
		const ready = this.#until((l) => l === 'readyok');
		this.send('isready');
		await ready;
	}
	/**
	 * Analyse a position. Returns the top `multipv` lines (cp for side to move, uci pv),
	 * best first. With `searchmoves`, only those moves are considered.
	 */
	async analyse(fen, { depth = 18, multipv = 1, searchmoves } = {}) {
		await this.ready;
		const lines = new Map();
		const done = this.#until(
			(l) => l.startsWith('bestmove'),
			(l) => {
				if (!l.startsWith('info') || !l.includes(' pv ')) return;
				const score = parseScore(l);
				if (score === null) return;
				const k = Number(l.match(/ multipv (\d+)/)?.[1] ?? 1);
				lines.set(k, { cp: score, pv: l.match(/ pv (.+)$/)[1].split(' ') });
			}
		);
		this.send(`setoption name MultiPV value ${multipv}`);
		this.send(`position fen ${fen}`);
		this.send(`go depth ${depth}${searchmoves ? ` searchmoves ${searchmoves.join(' ')}` : ''}`);
		await done;
		return [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
	}
	quit() {
		this.send('quit');
	}
}
