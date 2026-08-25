import { provideZonelessChangeDetection } from '@angular/core';

// TestBed providers for this project's `test` target (see project.json's
// `providersFile`). The consuming app runs zoneless (provideZonelessChangeDetection()
// in apps/kidsclub-app/src/main.ts) — no zone.js polyfill, no `zone.js/testing`
// — so TestBed needs the same provider to schedule change detection here.
// Must live under `src/` so it's part of the project's tsconfig.spec.json
// TypeScript program. The `@angular/build:unit-test` builder requires a
// default export of the provider array.
export default [provideZonelessChangeDetection()];
