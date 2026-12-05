// Study narration: browser speech synthesis when available and enabled, otherwise reading-time pauses.
// Every speak() resolves when the line is "done" (spoken or read), or immediately when cancelled.

const WPM = 180;

/** How long a caption should stay up when it isn't spoken (ms), scaled by playback rate. */
export function readingMs(text: string, rate = 1): number {
	const words = text.trim() ? text.trim().split(/\s+/).length : 0;
	const ms = words === 0 ? 1100 : Math.max(1800, (words / WPM) * 60000 + 700);
	return Math.round(ms / Math.max(0.25, rate));
}

export function speechAvailable(): boolean {
	return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** English voices, best first: neural/natural voices sound far better than the classic ones. */
export function rankedVoices(): SpeechSynthesisVoice[] {
	if (!speechAvailable()) return [];
	const score = (v: SpeechSynthesisVoice) =>
		(/natural|neural|online/i.test(v.name) ? 0 : /google/i.test(v.name) ? 1 : 2) * 10 + (v.lang.startsWith('en-GB') || v.lang.startsWith('en-US') ? 0 : 1);
	return speechSynthesis
		.getVoices()
		.filter((v) => v.lang.toLowerCase().startsWith('en'))
		.sort((a, b) => score(a) - score(b));
}

/** Voices load asynchronously in some browsers. */
export function onVoicesChanged(fn: () => void): () => void {
	if (!speechAvailable()) return () => {};
	speechSynthesis.addEventListener('voiceschanged', fn);
	return () => speechSynthesis.removeEventListener('voiceschanged', fn);
}

/** Make chess notation sound natural: "Nxf7+" -> "knight takes f7, check". */
export function speakableSan(san: string): string {
	if (san === 'O-O' || san === 'O-O+') return 'castles' + (san.endsWith('+') ? ', check' : '');
	if (san.startsWith('O-O-O')) return 'castles long' + (san.endsWith('+') ? ', check' : '');
	const piece: Record<string, string> = { N: 'knight ', B: 'bishop ', R: 'rook ', Q: 'queen ', K: 'king ' };
	let s = san.replace(/^([NBRQK])/, (_, p) => piece[p]);
	s = s.replace('x', ' takes ').replace(/=([NBRQ])/, (_, p) => ` promotes to ${piece[p].trim()}`);
	if (s.endsWith('#')) s = s.slice(0, -1) + ', checkmate';
	else if (s.endsWith('+')) s = s.slice(0, -1) + ', check';
	return s.replace(/\s+/g, ' ').trim();
}

/** Expand notation inside narration text so the voice doesn't spell it out letter by letter. */
export function speakableText(text: string): string {
	return text
		.replace(/\b(\d+)\.{3}\s?((?:[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=[NBRQ])?|O-O(?:-O)?)[+#]?)/g, (_, _n, san) => speakableSan(san))
		.replace(/\b(\d+)\.\s?((?:[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=[NBRQ])?|O-O(?:-O)?)[+#]?)/g, (_, _n, san) => speakableSan(san))
		.replace(/\.\.\.((?:[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=[NBRQ])?|O-O(?:-O)?)[+#]?)/g, (_, san) => speakableSan(san))
		.replace(/\b([NBRQK][a-h]?[1-8]?x?[a-h][1-8][+#]?)/g, (_, san) => speakableSan(san))
		.replace(/–/g, ' to ');
}

export class Narrator {
	private token = 0;
	private timer: ReturnType<typeof setTimeout> | undefined;

	constructor(private opts: { voice: () => boolean; voiceURI: () => string; rate: () => number }) {}

	/** Speak (or wait for) a caption. Resolves true when finished, false when cancelled. */
	speak(text: string): Promise<boolean> {
		this.cancel();
		const my = ++this.token;
		const rate = this.opts.rate();
		if (!text.trim() || !this.opts.voice() || !speechAvailable()) return this.wait(readingMs(text, rate), my);
		return new Promise((resolve) => {
			const u = new SpeechSynthesisUtterance(speakableText(text));
			const voices = rankedVoices();
			u.voice = voices.find((v) => v.voiceURI === this.opts.voiceURI()) ?? voices[0] ?? null;
			u.rate = rate;
			let settled = false;
			const done = (ok: boolean) => {
				if (settled) return;
				settled = true;
				clearTimeout(guard);
				// small breath between captions
				setTimeout(() => resolve(ok && my === this.token), ok ? 350 : 0);
			};
			u.onend = () => done(true);
			u.onerror = (e) => {
				// "interrupted"/"canceled" come from our own cancel(); anything else: fall back to reading time
				if (e.error === 'interrupted' || e.error === 'canceled') done(false);
				else this.wait(readingMs(text, rate), my).then((ok) => done(ok));
			};
			// some engines never fire onend; don't hang the player
			const guard = setTimeout(() => done(my === this.token), readingMs(text, rate) * 2.5 + 4000);
			speechSynthesis.speak(u);
		});
	}

	private pending: ((ok: boolean) => void) | undefined;

	private wait(ms: number, my: number): Promise<boolean> {
		return new Promise((resolve) => {
			this.pending = resolve;
			this.timer = setTimeout(() => {
				this.pending = undefined;
				resolve(my === this.token);
			}, ms);
		});
	}

	cancel() {
		this.token++;
		clearTimeout(this.timer);
		this.pending?.(false);
		this.pending = undefined;
		if (speechAvailable()) speechSynthesis.cancel();
	}
}
