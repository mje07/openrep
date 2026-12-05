/// <reference types="vitest/config" />
import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-static';
import { defineConfig } from 'vite';

// BASE_PATH is set by the GitHub Pages workflow (e.g. "/openrep"); empty for local dev.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		await sveltekit({
			adapter: adapter({ pages: 'build', assets: 'build', fallback: '404.html', strict: true }),
			paths: { base, relative: false },
			prerender: { handleHttpError: 'warn' }
		})
	],
	test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'] }
});
