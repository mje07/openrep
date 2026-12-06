// Downloads the authoring-only tools used by scripts/mine-maia.mjs into ./tools (gitignored):
//   - Lc0 (Leela Chess Zero) Windows CPU build, GPL-3.0  https://github.com/LeelaChessZero/lc0
//   - Maia-1 weights (1100/1500/1900), GPL-3.0          https://github.com/CSSLab/maia-chess
// Nothing here is shipped with the site.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const TOOLS = path.join(ROOT, 'tools');
const LC0_VERSION = 'v0.32.1';
const LC0_ZIP = `lc0-${LC0_VERSION}-windows-cpu-dnnl.zip`;
const LC0_URL = `https://github.com/LeelaChessZero/lc0/releases/download/${LC0_VERSION}/${LC0_ZIP}`;
const ELOS = [1100, 1500, 1900];
const maiaUrl = (elo) => `https://raw.githubusercontent.com/CSSLab/maia-chess/master/maia_weights/maia-${elo}.pb.gz`;

async function download(url, dest) {
	if (fs.existsSync(dest)) return console.log(`  = ${path.relative(ROOT, dest)} (already there)`);
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
	fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
	console.log(`  ↓ ${path.relative(ROOT, dest)}`);
}

fs.mkdirSync(path.join(TOOLS, 'lc0'), { recursive: true });
fs.mkdirSync(path.join(TOOLS, 'maia'), { recursive: true });

const zip = path.join(TOOLS, LC0_ZIP);
await download(LC0_URL, zip);
if (!fs.existsSync(path.join(TOOLS, 'lc0', 'lc0.exe'))) {
	// Windows 10+ ships bsdtar as tar.exe, which can extract zip files
	const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
	execFileSync(tar, ['-xf', zip, '-C', path.join(TOOLS, 'lc0')], { stdio: 'inherit' });
	console.log('  ✓ extracted lc0');
}
for (const elo of ELOS) await download(maiaUrl(elo), path.join(TOOLS, 'maia', `maia-${elo}.pb.gz`));

fs.writeFileSync(
	path.join(TOOLS, 'README.md'),
	`# Authoring tools (not shipped)\n\n- Lc0 ${LC0_VERSION} (GPL-3.0): ${LC0_URL}\n- Maia-1 weights ${ELOS.join(', ')} (GPL-3.0, CSSLab): https://github.com/CSSLab/maia-chess\n\nUsed by scripts/mine-maia.mjs to find moves club players commonly play.\n`
);
console.log('Done. Run: node scripts/mine-maia.mjs');
