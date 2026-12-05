import { resolve, asset } from '$app/paths';

/** Base-path-aware link for any internal pathname (works under GitHub Pages sub-paths). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const href = (path: string): string => (resolve as any)(path);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const assetUrl = (path: string): string => (asset as any)(path);
