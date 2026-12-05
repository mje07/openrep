<script lang="ts">
	import { onMount } from 'svelte';
	import { Chessground } from 'chessground';
	import type { Api } from 'chessground/api';
	import type { Key } from 'chessground/types';
	import type { DrawShape } from 'chessground/draw';
	import { settings } from '#lib/settings.svelte';
	import type { Arrow, Color } from '#lib/types';

	interface Props {
		fen: string;
		orientation?: Color;
		/** Side allowed to move; undefined = view only */
		movableColor?: Color;
		dests?: Map<string, string[]>;
		lastMove?: [string, string] | undefined;
		check?: boolean;
		arrows?: Arrow[];
		highlights?: Map<string, string>;
		onmove?: (orig: string, dest: string) => void;
		label?: string;
	}

	let {
		fen,
		orientation = 'white',
		movableColor,
		dests,
		lastMove,
		check = false,
		arrows = [],
		highlights,
		onmove,
		label = 'Chess board'
	}: Props = $props();

	let el: HTMLDivElement;
	let wrap: HTMLDivElement;
	let cg: Api | undefined;

	const turnOf = (f: string): Color => (f.split(' ')[1] === 'b' ? 'black' : 'white');

	function toShapes(list: Arrow[]): DrawShape[] {
		return list.map((a) => ({ orig: a.orig as Key, dest: a.dest as Key | undefined, brush: a.brush }));
	}

	function config() {
		return {
			fen,
			orientation,
			turnColor: turnOf(fen),
			lastMove: lastMove as Key[] | undefined,
			check: check ? turnOf(fen) : false,
			coordinates: settings.coordinates,
			animation: { enabled: settings.animation > 0, duration: settings.animation },
			viewOnly: false,
			movable: {
				free: false,
				color: movableColor ?? undefined,
				dests: (movableColor ? dests : new Map()) as Map<Key, Key[]>,
				showDests: true
			},
			highlight: { lastMove: true, check: true, custom: highlights as Map<Key, string> | undefined },
			drawable: { autoShapes: toShapes(arrows) }
		} as const;
	}

	onMount(() => {
		cg = Chessground(el, {
			...config(),
			premovable: { enabled: false },
			draggable: { enabled: true, showGhost: true },
			blockTouchScroll: true,
			drawable: {
				enabled: true,
				visible: true,
				defaultSnapToValidMove: true,
				autoShapes: toShapes(arrows),
				brushes: {
					green: { key: 'g', color: '#15a065', opacity: 0.85, lineWidth: 10 },
					red: { key: 'r', color: '#e0402a', opacity: 0.85, lineWidth: 10 },
					blue: { key: 'b', color: '#2f74e0', opacity: 0.85, lineWidth: 10 },
					yellow: { key: 'y', color: '#e6a21a', opacity: 0.85, lineWidth: 10 },
					paleBlue: { key: 'pb', color: '#003088', opacity: 0.4, lineWidth: 15 },
					paleGreen: { key: 'pg', color: '#4a4', opacity: 0.4, lineWidth: 15 },
					paleRed: { key: 'pr', color: '#a32', opacity: 0.4, lineWidth: 15 },
					paleGrey: { key: 'pgr', color: '#4a4a4a', opacity: 0.35, lineWidth: 15 },
					purple: { key: 'purple', color: '#68217a', opacity: 0.65, lineWidth: 10 },
					pink: { key: 'pink', color: '#ee2080', opacity: 0.5, lineWidth: 10 },
					white: { key: 'white', color: 'white', opacity: 1, lineWidth: 10 }
				}
			},
			events: {
				move: () => {}
			},
			movable: {
				...config().movable,
				events: { after: (orig: Key, dest: Key) => onmove?.(orig, dest) }
			}
		});
		// Chessground caches the board's screen position and only refreshes it on resize/scroll.
		// Layout shifts elsewhere on the page (e.g. text above the board wrapping) would make
		// clicks land on the wrong square, so refresh the cache at the start of every interaction.
		const refresh = () => cg?.state.dom.bounds.clear();
		const opts = { capture: true, passive: true } as const;
		wrap.addEventListener('mousedown', refresh, opts);
		wrap.addEventListener('touchstart', refresh, opts);
		return () => {
			wrap.removeEventListener('mousedown', refresh, opts);
			wrap.removeEventListener('touchstart', refresh, opts);
			cg?.destroy();
		};
	});

	// Push prop changes into chessground.
	$effect(() => {
		const c = config();
		if (!cg) return;
		cg.set({
			fen: c.fen,
			orientation: c.orientation,
			turnColor: c.turnColor,
			lastMove: c.lastMove,
			check: c.check,
			coordinates: c.coordinates,
			animation: c.animation,
			movable: { color: c.movable.color, dests: c.movable.dests },
			highlight: c.highlight
		});
		cg.setAutoShapes(c.drawable.autoShapes);
	});

	/** Shake the board to signal a wrong move. */
	export function shake() {
		wrap?.animate(
			[
				{ transform: 'translateX(0)' },
				{ transform: 'translateX(-8px)' },
				{ transform: 'translateX(7px)' },
				{ transform: 'translateX(-5px)' },
				{ transform: 'translateX(3px)' },
				{ transform: 'translateX(0)' }
			],
			{ duration: 360, easing: 'ease-out' }
		);
	}

	/** Re-sync the board with props (e.g. to snap back an illegal/wrong move). */
	export function reset() {
		if (!cg) return;
		const c = config();
		cg.set({ fen: c.fen, lastMove: c.lastMove, turnColor: c.turnColor, check: c.check, movable: { color: c.movable.color, dests: c.movable.dests } });
	}
</script>

<div class="board-wrap" bind:this={wrap} role="img" aria-label={label}>
	<div class="board" bind:this={el}></div>
</div>

<style>
	.board-wrap {
		position: relative;
		width: 100%;
		aspect-ratio: 1;
		container-type: inline-size;
		border-radius: var(--radius-s);
		box-shadow: var(--shadow-l);
		overflow: hidden;
		touch-action: none;
	}
	.board {
		width: 100%;
		height: 100%;
	}
</style>
