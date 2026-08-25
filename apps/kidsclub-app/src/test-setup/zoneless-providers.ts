import { provideZonelessChangeDetection } from '@angular/core';

// TestBed providers for this project's `test` target (see project.json's
// `providersFile`). Mirrors main.ts's runtime provideZonelessChangeDetection()
// — no zone.js polyfill is loaded (no `zone.js/testing` either), so TestBed
// needs this to schedule change detection the same way the app does. Must
// live under `src/` so it's part of the project's tsconfig.spec.json
// TypeScript program (`@angular/build:unit-test` compiles it as Angular
// metadata alongside the specs). The `@angular/build:unit-test` builder
// requires a default export of the provider array.
export default [provideZonelessChangeDetection()];
