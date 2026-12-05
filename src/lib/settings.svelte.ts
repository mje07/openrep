import { browser } from '$app/env';

export type Theme = 'system' | 'light' | 'dark';
export type BoardTheme = 'green' | 'wood' | 'ocean' | 'slate';

export interface Settings {
	theme: Theme;
	board: BoardTheme;
	sound: boolean;
	coordinates: boolean;
	animation: number; // ms
	dailyGoal: number; // XP
	autoNext: boolean; // auto-advance to next line after a drill
	explorer: boolean;
}

const KEY = 'openrep:settings';
const defaults: Settings = {
	theme: 'system',
	board: 'green',
	sound: true,
	coordinates: true,
	animation: 220,
	dailyGoal: 60,
	autoNext: false,
	explorer: true
};

function load(): Settings {
	if (!browser) return { ...defaults };
	try {
		return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
	} catch {
		return { ...defaults };
	}
}

export const settings: Settings = $state(load());

export function applyTheme() {
	if (!browser) return;
	const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
	document.documentElement.dataset.theme = dark ? 'dark' : 'light';
	document.documentElement.dataset.board = settings.board;
}

export function saveSettings() {
	if (!browser) return;
	localStorage.setItem(KEY, JSON.stringify(settings));
	applyTheme();
}
