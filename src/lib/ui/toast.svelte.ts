export interface Toast {
	id: number;
	kind: 'achievement' | 'level' | 'info' | 'error';
	title: string;
	body?: string;
	icon?: string;
}

export const toasts: Toast[] = $state([]);
let n = 0;

export function toast(t: Omit<Toast, 'id'>, ms = 4200) {
	const id = ++n;
	toasts.push({ ...t, id });
	setTimeout(() => dismiss(id), ms);
}

export function dismiss(id: number) {
	const i = toasts.findIndex((t) => t.id === id);
	if (i >= 0) toasts.splice(i, 1);
}
