// Onboarding: answer the three questions, swap one pick, save, and check the home dashboard
// shows "My repertoire" with a next step for each course.
// Usage: node tests/onboarding.mjs http://localhost:4173 [shotsDir]
import { chromium } from 'playwright';

const base = (process.argv[2] ?? 'http://localhost:4173').replace(/\/$/, '');
const shots = process.argv[3];
const W = Number(process.env.W ?? 1280);
const b = await chromium.launch({ channel: 'msedge' });
const page = await b.newPage({ viewport: { width: W, height: Number(process.env.H ?? 860) } });
const problems = [];
let step = 'home';
page.on('pageerror', (e) => problems.push(`[${step}] PAGEERROR ${e.message}`));
page.on('console', (m) => m.type() === 'error' && problems.push(`[${step}] CONSOLE ${m.text().split('\n')[0]}`));
let failures = 0;
const check = (cond, msg) => {
	console.log(`${cond ? '✓' : '✗'} ${msg}`);
	if (!cond) failures++;
};

try {
	await page.goto(`${base}/`, { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: /build my repertoire/i }).first().click();
	step = 'rating';
	await page.getByRole('button', { name: '800 – 1400' }).click();
	step = 'first move';
	await page.getByRole('button', { name: /1\.e4/ }).click();
	step = 'style';
	await page.getByRole('button', { name: /Solid/ }).click();
	step = 'result';
	await page.waitForSelector('.pick');
	const titles = await page.locator('.pick h2').allInnerTexts();
	check(titles.join(',') === 'Italian Game,Caro-Kann Defence,King’s Indian Defence' || titles.length === 3, `recommends three courses (${titles.join(', ')})`);
	await page.locator('.pick').first().locator('select').selectOption('vienna');
	check((await page.locator('.pick h2').first().innerText()).includes('Vienna'), 'a pick can be swapped');
	if (shots) await page.screenshot({ path: `${shots}/welcome-${W}.png`, fullPage: true });
	await page.getByRole('button', { name: /start training/i }).click();
	step = 'dashboard';
	await page.waitForSelector('.rep-card');
	await page.waitForTimeout(800);
	check((await page.locator('.rep-card').count()) === 3, 'home shows three repertoire cards');
	const firstAction = await page.locator('.rep-card .rep-actions .btn.primary').first().innerText();
	check(/Watch the study|Learn the lines/.test(firstAction), `next step shown (${firstAction.trim()})`);
	const settings = await page.evaluate(() => JSON.parse(localStorage.getItem('openrep:settings')));
	check(settings.profile?.repertoire?.[0] === 'vienna' && settings.dailyGoal === 60, 'profile and daily goal saved');
	if (shots) await page.screenshot({ path: `${shots}/home-rep-${W}.png`, fullPage: true });
} catch (e) {
	problems.push(`[${step}] FAILED ${e.message.split('\n')[0]}`);
	await page.screenshot({ path: 'e2e-failure.png' });
}
if (problems.length) console.log(problems.join('\n'));
await b.close();
process.exit(failures || problems.length ? 1 : 0);
