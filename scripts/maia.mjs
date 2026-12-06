// Maia (human-like move prediction) via Lc0. Authoring only: see scripts/setup-maia.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
export const MAIA_ELOS = [1100, 1500, 1900];

/**
 * Parse Lc0 VerboseMoveStats output into { uci: probability (0–1) }.
 * Lines look like: "info string e7e5  (322 ) N: 0 (+ 0) (P: 42.30%) ..."
 */
export function parsePolicy(lines) {
	const out = {};
	for (const l of lines) {
		const m = l.match(/^info string ([a-h][1-8][a-h][1-8][qrbn]?)\s.*\(P:\s*([\d.]+)%\)/);
		if (m) out[m[1]] = Number(m[2]) / 100;
	}
	return out;
}

/** Lc0 castling is king-takes-rook (e1h1); convert to standard UCI (e1g1). */
export function normaliseCastling(uci, fen) {
	const board = fen.split(' ')[0];
	const kingOn = (sq) => {
		const rows = board.split('/');
		const r = 8 - Number(sq[1]);
		let f = 0;
		for (const ch of rows[r]) {
			if (/\d/.test(ch)) f += Number(ch);
			else {
				if (f === sq.charCodeAt(0) - 97) return ch === 'K' || ch === 'k';
				f++;
			}
		}
		return false;
	};
	const map = { e1h1: 'e1g1', e1a1: 'e1c1', e8h8: 'e8g8', e8a8: 'e8c8' };
	return map[uci] && kingOn(uci.slice(0, 2)) ? map[uci] : uci;
}

export class Maia {
	constructor(elo) {
		const exe = path.join(ROOT, 'tools', 'lc0', process.platform === 'win32' ? 'lc0.exe' : 'lc0');
		const weights = path.join(ROOT, 'tools', 'maia', `maia-${elo}.pb.gz`);
		if (!fs.existsSync(exe) || !fs.existsSync(weights)) throw new Error('Maia tools missing: run node scripts/setup-maia.mjs');
		this.p = spawn(exe, [`--weights=${weights}`], { stdio: ['pipe', 'pipe', 'ignore'] });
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
		this.send('setoption name VerboseMoveStats value true');
		// Maia's probabilities are only meaningful without Lc0's default policy flattening
		this.send('setoption name PolicyTemperature value 1');
		const ready = this.#until((l) => l === 'readyok');
		this.send('isready');
		await ready;
	}
	/** Human move probabilities for a position: { uci: p }. */
	async policy(fen) {
		await this.ready;
		const lines = [];
		const done = this.#until((l) => l.startsWith('bestmove'), (l) => lines.push(l));
		this.send(`position fen ${fen}`);
		this.send('go nodes 1');
		await done;
		const raw = parsePolicy(lines);
		return Object.fromEntries(Object.entries(raw).map(([u, p]) => [normaliseCastling(u, fen), p]));
	}
	quit() {
		this.send('quit');
	}
}
