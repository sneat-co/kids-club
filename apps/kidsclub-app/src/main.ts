// Main entry point for template.app
import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import {
  provideRouter,
  withComponentInputBinding,
  withRouterConfig,
} from '@angular/router';
import {
  getStandardSneatProviders,
  isLocalhost,
  provideAppInfo,
  provideRolesByType,
} from '@sneat/app';
import { SneatApiBaseUrl } from '@sneat/api';
import type { SneatApp } from '@sneat/core';
import { authRoutes } from '@sneat/auth-ui';
import { provideKidsclub } from '@sneat/extension-kidsclub';
import { App } from './app/app';
import { appRoutes } from './app/app.routes';
import { kidsclubAppEnvironmentConfig } from './environments/environment';
import { registerIonicons } from './register-ionicons';

bootstrapApplication(App, {
  providers: [
    // Zoneless change detection: no zone.js polyfill is loaded (build target
    // `polyfills` is explicitly empty — see project.json), so this is the
    // only thing scheduling change detection. Signals + this provider replace
    // zone.js patching; TestBed gets the matching provider via the `test`
    // target's `providersFile` (apps/kidsclub-app/src/test-setup/zoneless-providers.ts).
    provideZonelessChangeDetection(),
    ...getStandardSneatProviders(kidsclubAppEnvironmentConfig),
    // kidsclub-app is served by `nx serve` on :4200 while the local sneat-go
    // backend (the e2e harness — apps/kidsclub-app-e2e/scripts/local-stack.sh)
    // runs on :4300: two different origins, unlike gameboardd which serves its
    // SPA and API same-origin. getStandardSneatProviders() would otherwise
    // point emulator-mode API calls at the generic `https://local-api.sneat.ws/
    // v0/` proxy host, which this repo has no TLS/hosts-file setup for. Target
    // the local backend directly instead; sneat-go's CORS allows any
    // `http://localhost:*` origin (github.com/sneat-co/sneat-go-core security.
    // VerifyOrigin), so no proxy is needed. Production (non-localhost) is
    // unaffected — getStandardSneatProviders wins there.
    ...(isLocalhost()
      ? [{ provide: SneatApiBaseUrl, useValue: 'http://localhost:4300/v0/' }]
      : []),
    // Bind the template contract token (KIDSCLUB_SERVICE) to its concrete
    // implementation. The app is the composition root and wires the runtime.
    ...provideKidsclub(),
    // `as SneatApp`: the template's placeholder appId isn't in @sneat/core's
    // SneatApp union yet. Remove the cast once @sneat/core allows any string
    // (or once the renamed app's id is registered).
    provideAppInfo({ appId: 'kidsclub' as SneatApp, appTitle: 'Kids Club' }),
    // withComponentInputBinding(): new-club and club-details read spaceType/
    // spaceID/clubID via input.required(), bound from the route params.
    // paramsInheritanceStrategy 'always': clubs/:clubID inherits the parent
    // space route's :spaceType/:spaceID params. Mirrors rsvp-express-app.
    provideRouter(
      [...appRoutes, ...authRoutes],
      withComponentInputBinding(),
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
    ),
    provideRolesByType(undefined),
  ],
}).catch((err) => console.error(err));

registerIonicons();
