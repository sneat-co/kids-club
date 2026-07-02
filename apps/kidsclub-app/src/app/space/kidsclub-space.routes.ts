import { Route } from '@angular/router';
import { AuthGuard } from '@angular/fire/auth-guard';
import { redirectToLoginIfNotSignedIn } from '@sneat/auth-core';
import { SpaceComponentBaseParams } from '@sneat/space-components';

// Thin, kidsclub-only space shell. It provides SpaceComponentBaseParams (which
// resolves the active space from the :spaceType/:spaceID route params) to all
// children — unlike sneat-app's @sneat/space-pages, which bundles every
// extension. This keeps kidsclub-app decoupled while reusing the published
// @sneat/space-components context wiring.
//
// Task 9: mounts the operator's club-details page (clubs/:clubID). It is
// entered from the new-club create redirect (replaceUrl) and, later, from a
// space-level club list. :spaceType/:spaceID inherit from this shell's route
// via the app's paramsInheritanceStrategy:'always' (main.ts), and bind to
// ClubDetailsPageComponent's input.required() via withComponentInputBinding().
// Task 10 adds the parent-facing routes.
//
// canActivate: [AuthGuard] (mirrors every other authenticated route in
// app.routes.ts): every space-scoped page here requires a signed-in space
// member (getRoster() 401s otherwise), but this shell previously had no
// guard, so a cold load/reload raced Firebase's async session restore
// against ClubDetailsPageComponent.ngOnInit()'s immediate getRoster() call —
// firing before SneatApiService had an ID token and permanently failing with
// "Failed to load the roster." (ngOnInit fetches once, no retry). The guard
// blocks activation until auth resolves, closing that race.
export const templateSpaceRoutes: Route[] = [
  {
    path: '',
    providers: [SpaceComponentBaseParams],
    canActivate: [AuthGuard],
    data: { authGuardPipe: () => redirectToLoginIfNotSignedIn },
    children: [
      {
        // kidsclub-specific side menu (space selector) instead of the generic
        // SpaceMenuComponent, which hardcodes every sneat-app extension
        // (Assets, Budget, Contacts, …) — none of which exist here.
        path: '',
        loadComponent: () =>
          import('@sneat/extension-kidsclub-shared').then(
            (m) => m.KidsclubSpaceMenuComponent,
          ),
        outlet: 'menu',
      },
      {
        path: 'clubs/:clubID',
        loadComponent: () =>
          import('@sneat/extension-kidsclub-shared').then(
            (m) => m.ClubDetailsPageComponent,
          ),
      },
    ],
  },
];
