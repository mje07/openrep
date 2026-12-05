// Stockfish 19 (lite, single-threaded WASM) running in a Web Worker. Loaded on demand.
import { assetUrl } from '#lib/paths';

export interface EngineInfo {
	cp?: number; // centipawns from White's perspective
	mate?: number;
	depth: number;
	pv?: string[];
}

export class Engine {
	private worker: Worker;
	private ready: Promise<void>;
	private listeners = new Set<(line: string) => void>();

	constructor() {
		this.worker = new Worker(assetUrl('/engine/stockfish-19-lite-single.js'));
		this.worker.onmessage = (e) => {
			const line = typeof e.data === 'string' ? e.data : '';
			for (const l of this.listeners) l(line);
		};
		this.ready = this.waitFor('uciok', () => this.send('uci')).then(() => this.waitFor('readyok', () => this.send('isready'))).then(() => undefined);
	}

	private send(cmd: string) {
		this.worker.postMessage(cmd);
	}

	private waitFor(token: string, start: () => void): Promise<string> {
		return new Promise((res) => {
			const fn = (l: string) => {
				if (l.startsWith(token)) {
					this.listeners.delete(fn);
					res(l);
				}
			};
			this.listeners.add(fn);
			start();
		});
	}

	/** Find a move. `skill` 0–20 maps to Stockfish's Skill Level; movetime in ms. */
	async bestMove(fen: string, opts: { skill?: number; movetime?: number; onInfo?: (i: EngineInfo) => void } = {}): Promise<string | null> {
		await this.ready;
		this.send('stop');
		this.send(`setoption name Skill Level value ${opts.skill ?? 20}`);
		this.send(`position fen ${fen}`);
		const whiteToMove = fen.split(' ')[1] === 'w';
		const info = (l: string) => {
			if (!l.startsWith('info') || !l.includes(' score ')) return;
			const depth = Number(l.match(/ depth (\d+)/)?.[1] ?? 0);
			const cp = l.match(/ score cp (-?\d+)/)?.[1];
			const mate = l.match(/ score mate (-?\d+)/)?.[1];
			const pv = l.match(/ pv (.+)$/)?.[1]?.split(' ');
			const sign = whiteToMove ? 1 : -1;
			opts.onInfo?.({ depth, cp: cp !== undefined ? sign * Number(cp) : undefined, mate: mate !== undefined ? sign * Number(mate) : undefined, pv });
		};
		this.listeners.add(info);
		const line = await this.waitFor('bestmove', () => this.send(`go movetime ${opts.movetime ?? 800}`));
		this.listeners.delete(info);
		const mv = line.split(' ')[1];
		return mv && mv !== '(none)' ? mv : null;
	}

	/** Evaluate a position to a given depth. */
	async evaluate(fen: string, depth = 14, onInfo?: (i: EngineInfo) => void) {
		await this.ready;
		this.send('stop');
		this.send('setoption name Skill Level value 20');
		this.send(`position fen ${fen}`);
		let last: EngineInfo = { depth: 0 };
		const whiteToMove = fen.split(' ')[1] === 'w';
		const info = (l: string) => {
			if (!l.startsWith('info') || !l.includes(' score ')) return;
			const sign = whiteToMove ? 1 : -1;
			const cp = l.match(/ score cp (-?\d+)/)?.[1];
			const mate = l.match(/ score mate (-?\d+)/)?.[1];
			last = { depth: Number(l.match(/ depth (\d+)/)?.[1] ?? 0), cp: cp !== undefined ? sign * Number(cp) : undefined, mate: mate !== undefined ? sign * Number(mate) : undefined };
			onInfo?.(last);
		};
		this.listeners.add(info);
		await this.waitFor('bestmove', () => this.send(`go depth ${depth}`));
		this.listeners.delete(info);
		return last;
	}

	stop() {
		this.send('stop');
	}

	destroy() {
		this.worker.terminate();
		this.listeners.clear();
	}
}
