/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
// Offline support: precache the app shell, prerendered pages and static assets.
import { immutable, assets, prerendered } from '$app/manifest';
import { version } from '$app/env';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `openrep-${version}`;
// Large engine files are cached lazily on first use rather than precached.
const PRECACHE = [...immutable, ...assets.filter((a) => !a.path.includes('/engine/')), ...prerendered].map((x) => x.path);

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((c) => c.addAll(PRECACHE))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);
	if (url.origin !== location.origin) return; // explorer API, YouTube, etc. go straight to network

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
			if (cached) return cached;
			try {
				const res = await fetch(req);
				if (res.ok && (url.pathname.includes('/engine/') || url.pathname.includes('/_app/'))) cache.put(req, res.clone());
				return res;
			} catch (e) {
				if (req.mode === 'navigate') {
					const fallback = (await cache.match(prerendered[0]?.path ?? '/')) ?? undefined;
					if (fallback) return fallback;
				}
				throw e;
			}
		})()
	);
});
