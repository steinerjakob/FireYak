import { setWorkerUrl } from 'maplibre-gl';
// Bundled by Vite as its own hashed `.js` asset (like the hose-routing worker),
// so it is precached by the PWA and served with a JavaScript MIME type by the
// native app servers.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

/**
 * Points MapLibre at its web worker. Must run before the first map is built.
 *
 * MapLibre 6 ships the worker as a separate module and derives its URL at
 * runtime from the library's own `import.meta.url`. Vite can't see that
 * reference, so the file is never emitted (the map stays blank), and on iOS
 * (`capacitor://` origin) MapLibre derives no URL at all, because it only
 * does so for http(s) pages.
 */
export function configureMapLibreWorker(): void {
	setWorkerUrl(maplibreWorkerUrl);
}
