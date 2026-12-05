// Tiny synthesized sound effects (no audio files needed).
import { settings } from '#lib/settings.svelte';

let ctx: AudioContext | undefined;
function ac() {
	ctx ??= new AudioContext();
	if (ctx.state === 'suspended') ctx.resume();
	return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.15, when = 0, slide?: number) {
	const c = ac();
	const t = c.currentTime + when;
	const o = c.createOscillator();
	const g = c.createGain();
	o.type = type;
	o.frequency.setValueAtTime(freq, t);
	if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
	g.gain.setValueAtTime(0.0001, t);
	g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
	g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
	o.connect(g).connect(c.destination);
	o.start(t);
	o.stop(t + dur + 0.02);
}

function noise(dur: number, gain: number, freq: number) {
	const c = ac();
	const len = Math.floor(c.sampleRate * dur);
	const buf = c.createBuffer(1, len, c.sampleRate);
	const data = buf.getChannelData(0);
	for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
	const src = c.createBufferSource();
	src.buffer = buf;
	const f = c.createBiquadFilter();
	f.type = 'bandpass';
	f.frequency.value = freq;
	f.Q.value = 1.2;
	const g = c.createGain();
	g.gain.value = gain;
	src.connect(f).connect(g).connect(c.destination);
	src.start();
}

export type Sfx = 'move' | 'capture' | 'check' | 'correct' | 'wrong' | 'complete' | 'castle';

export function play(s: Sfx) {
	if (!settings.sound || typeof window === 'undefined') return;
	// Browsers block audio until the user has interacted with the page.
	if (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
	try {
		switch (s) {
			case 'move':
				noise(0.07, 0.9, 1800);
				break;
			case 'castle':
				noise(0.06, 0.8, 1800);
				setTimeout(() => noise(0.06, 0.8, 1600), 90);
				break;
			case 'capture':
				noise(0.11, 1.3, 1100);
				break;
			case 'check':
				noise(0.07, 0.9, 1800);
				tone(880, 0.12, 'triangle', 0.06, 0.02);
				break;
			case 'correct':
				tone(660, 0.09, 'sine', 0.08);
				tone(990, 0.14, 'sine', 0.07, 0.07);
				break;
			case 'wrong':
				tone(220, 0.22, 'square', 0.04, 0, 150);
				break;
			case 'complete':
				[523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.09));
				break;
		}
	} catch {
		/* audio unavailable */
	}
}

export function sfxForSan(san: string): Sfx {
	if (san.includes('+') || san.includes('#')) return 'check';
	if (san.startsWith('O-O')) return 'castle';
	if (san.includes('x')) return 'capture';
	return 'move';
}
