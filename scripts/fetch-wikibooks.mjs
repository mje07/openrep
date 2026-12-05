// Research aid: pulls pages from the Wikibooks "Chess Opening Theory" book (CC BY-SA 4.0)
// into content/_raw/ so course authors can cross-check lines and cite sources.
// Usage: node scripts/fetch-wikibooks.mjs "Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4"
// Text from Wikibooks that is adapted into a course must be credited in that course's "sources".
import fs from 'node:fs';
import path from 'node:path';

const pages = process.argv.slice(2);
if (!pages.length) {
	console.log('Pass one or more Wikibooks page titles, e.g. "Chess_Opening_Theory/1._d4/1...d5/2._c4"');
	process.exit(0);
}
const out = path.resolve(import.meta.dirname, '..', 'content', '_raw');
fs.mkdirSync(out, { recursive: true });
for (const title of pages) {
	const url = new URL('https://en.wikibooks.org/w/api.php');
	url.search = new URLSearchParams({ action: 'parse', page: title, prop: 'wikitext|revid', format: 'json', formatversion: '2' });
	const res = await fetch(url, { headers: { 'User-Agent': 'OpenRep-course-tools/0.1 (open-source chess trainer)' } });
	const data = await res.json();
	if (data.error) {
		console.error(`${title}: ${data.error.info}`);
		continue;
	}
	const file = path.join(out, title.replace(/[^\w.-]+/g, '_') + '.wiki');
	const header = `<!-- Source: https://en.wikibooks.org/wiki/${encodeURI(title)} (revision ${data.parse.revid}). License: CC BY-SA 4.0 -->\n`;
	fs.writeFileSync(file, header + data.parse.wikitext);
	console.log(`saved ${path.relative(process.cwd(), file)}`);
}
