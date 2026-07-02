// Main entry point for template.app
import { bootstrapApplication } from '@angular/platform-browser';
import {
  provideRouter,
  withComponentInputBinding,
  withRouterConfig,
} from '@angular/router';
import {
  getStandardSneatProviders,
  provideAppInfo,
  provideRolesByType,
} from '@sneat/app';
import type { SneatApp } from '@sneat/core';
import { authRoutes } from '@sneat/auth-ui';
import { provideKidsclubInternal } from '@sneat/extension-kidsclub-internal';
import { App } from './app/app';
import { appRoutes } from './app/app.routes';
import { kidsclubAppEnvironmentConfig } from './environments/environment';
import { registerIonicons } from './register-ionicons';

bootstrapApplication(App, {
  providers: [
    ...getStandardSneatProviders(kidsclubAppEnvironmentConfig),
    // Bind the template contract token (KIDSCLUB_SERVICE) to its concrete
    // implementation. The app is the composition root and may wire -internal.
    ...provideKidsclubInternal(),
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
