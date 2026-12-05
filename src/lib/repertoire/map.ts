// Course map: all lines of a course as a move trie, with linear stretches compressed into one row.
import type { Course, LineKind } from '#lib/types';
import { moveNumber } from '#lib/chess/util';

export interface MapNode {
	/** moves shown on this row, e.g. ["1.e4", "e5", "2.Nf3"]; a row never starts with a bare black move */
	moves: string[];
	children: MapNode[];
	/** lines that end exactly here */
	ends: { id: string; title: string; kind: LineKind }[];
}

interface Trie {
	san: string;
	num: string;
	white: boolean;
	children: Map<string, Trie>;
	ends: MapNode['ends'];
}

export function buildMap(course: Course): MapNode {
	const root: Trie = { san: '', num: '', white: false, children: new Map(), ends: [] };
	for (const ch of course.chapters) {
		for (const v of ch.variations) {
			let node = root;
			v.moves.forEach((m, i) => {
				let next = node.children.get(m.san);
				if (!next) node.children.set(m.san, (next = { san: m.san, num: moveNumber(v.startFen, i), white: m.color === 'white', children: new Map(), ends: [] }));
				node = next;
			});
			node.ends.push({ id: v.id, title: v.title, kind: v.kind });
		}
	}
	return compress(root);
}

function compress(t: Trie): MapNode {
	const moves: string[] = [];
	const push = (n: Trie) => moves.push(n.white || moves.length === 0 ? `${n.num}${n.san}` : n.san);
	if (t.san) push(t);
	let cur = t;
	while (cur.children.size === 1 && cur.ends.length === 0) {
		cur = [...cur.children.values()][0];
		push(cur);
	}
	return { moves, ends: cur.ends, children: [...cur.children.values()].map(compress) };
}
