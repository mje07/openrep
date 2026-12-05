// Minimal PGN reader for course files.
// Each "game" in a chapter file is one variation (a single mainline, no nested variations).
// Supported: [Tag "value"] headers, move numbers, SAN moves, {comments} with optional
// [%cal Ge2e4,Rd7d5] arrows and [%csl Gd4,Re5] circled squares (lichess/ChessBase syntax).

const BRUSH = { G: 'green', R: 'red', Y: 'yellow', B: 'blue' };

/** Split a PGN file into raw game strings. */
export function splitGames(text) {
	const games = [];
	let cur = [];
	let inMoves = false;
	for (const line of text.replace(/\r/g, '').split('\n')) {
		const t = line.trim();
		if (t.startsWith('[') && inMoves) {
			games.push(cur.join('\n'));
			cur = [];
			inMoves = false;
		}
		if (t && !t.startsWith('[') && !t.startsWith('%')) inMoves = true;
		cur.push(line);
	}
	if (cur.join('').trim()) games.push(cur.join('\n'));
	return games;
}

/** Extract arrows/circles annotations from a comment and return cleaned text. */
export function parseComment(raw) {
	const arrows = [];
	const circles = [];
	const text = raw
		.replace(/\[%cal\s+([^\]]+)\]/g, (_, list) => {
			for (const a of list.split(',')) {
				const m = a.trim().match(/^([GRYB])([a-h][1-8])([a-h][1-8])$/);
				if (m) arrows.push({ orig: m[2], dest: m[3], brush: BRUSH[m[1]] });
				else throw new Error(`Bad arrow "${a}"`);
			}
			return '';
		})
		.replace(/\[%csl\s+([^\]]+)\]/g, (_, list) => {
			for (const c of list.split(',')) {
				const m = c.trim().match(/^([GRYB])([a-h][1-8])$/);
				if (m) circles.push({ orig: m[2], brush: BRUSH[m[1]] });
				else throw new Error(`Bad circle "${c}"`);
			}
			return '';
		})
		.replace(/\s+/g, ' ')
		.trim();
	return { text, arrows, circles };
}

/** Parse a single game into headers + token list. */
export function parseGame(raw) {
	const headers = {};
	let body = '';
	for (const line of raw.split('\n')) {
		const m = line.trim().match(/^\[(\w+)\s+"(.*)"\]$/);
		if (m) headers[m[1]] = m[2];
		else body += line + '\n';
	}
	const tokens = [];
	let i = 0;
	while (i < body.length) {
		const ch = body[i];
		if (/\s/.test(ch)) {
			i++;
		} else if (ch === '{') {
			const end = body.indexOf('}', i);
			if (end < 0) throw new Error('Unclosed comment');
			tokens.push({ type: 'comment', value: body.slice(i + 1, end) });
			i = end + 1;
		} else if (ch === '(') {
			throw new Error('Nested variations are not supported; write each line as its own game');
		} else if (ch === ';') {
			const end = body.indexOf('\n', i);
			i = end < 0 ? body.length : end;
		} else {
			let j = i;
			while (j < body.length && !/[\s{}()]/.test(body[j])) j++;
			const word = body.slice(i, j);
			i = j;
			if (/^\d+\.+$/.test(word)) continue; // move number "12." or "12..."
			const stripped = word.replace(/^\d+\.+/, ''); // "12.e4" glued
			if (['1-0', '0-1', '1/2-1/2', '*'].includes(stripped)) continue;
			if (/^\$\d+$/.test(stripped)) continue; // NAGs
			tokens.push({ type: 'move', value: stripped.replace(/[!?]+$/, '') });
		}
	}
	return { headers, tokens };
}
