import { Route } from '@angular/router';
import { KidsclubSpaceMenuComponent } from '@sneat/extension-kidsclub-shared';
import { SpaceComponentBaseParams } from '@sneat/space-components';

// Thin, kidsclub-only space shell. It provides SpaceComponentBaseParams (which
// resolves the active space from the :spaceType/:spaceID route params) to all
// children — unlike sneat-app's @sneat/space-pages, which bundles every
// extension. This keeps kidsclub-app decoupled while reusing the published
// @sneat/space-components context wiring.
//
// TEMPORARY (Task 7): the template's list demo pages (mounted here via
// templateRoutes) were deleted along with the rest of the list demo. This
// mounts no pages yet — Tasks 9/10 add the real operator/parent routes.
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
        component: KidsclubSpaceMenuComponent,
        outlet: 'menu',
      },
    ],
  },
];
