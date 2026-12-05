/** XP needed to *reach* level n (level 1 = 0 XP). Grows gently: 0, 100, 250, 450, 700, ... */
export function xpForLevel(n: number): number {
	return 25 * (n - 1) * (n + 2);
}

export function levelInfo(xp: number) {
	let level = 1;
	while (xp >= xpForLevel(level + 1)) level++;
	const base = xpForLevel(level);
	const next = xpForLevel(level + 1);
	return { level, into: xp - base, span: next - base, pct: (xp - base) / (next - base) };
}

export const LEVEL_TITLES = [
	'Pawn pusher',
	'Opening rookie',
	'Centre grabber',
	'Developer',
	'Castler',
	'Tactician',
	'Theory buff',
	'Repertoire builder',
	'Opening expert',
	'Book worm',
	'Master of the opening'
];

export const levelTitle = (level: number) => LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];
