import { Route } from '@angular/router';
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
export const templateSpaceRoutes: Route[] = [
  {
    path: '',
    providers: [SpaceComponentBaseParams],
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
