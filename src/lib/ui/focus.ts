import { onMount } from 'svelte';

/** Hide the app chrome (phone top bar + bottom tabs) while a training screen is mounted. */
export function useFocusMode() {
	onMount(() => {
		document.body.dataset.focus = '1';
		return () => {
			delete document.body.dataset.focus;
		};
	});
}
