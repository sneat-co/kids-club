import { Route } from '@angular/router';
import { AuthGuard } from '@angular/fire/auth-guard';
import { redirectToLoginIfNotSignedIn } from '@sneat/auth-core';

export const appRoutes: Route[] = [
  {
    // Public parent entry point (Task 10): reached via the QR code / link
    // shown on the operator's club-details page. PUBLIC — no guard, no auth
    // — getClubPublic() works unauthenticated. Shows the waiver and hands
    // off to /club/:clubID/register on "Register your child".
    path: 'club/:clubID',
    loadComponent: () =>
      import('@sneat/extension-kidsclub-shared').then(
        (m) => m.ClubPublicPageComponent,
      ),
  },
  {
    // Parent registration form (Task 10). Guarded like the rest of the app's
    // authenticated routes: redirectToLoginIfNotSignedIn appends
    // '#'+location.pathname to '/login', and LoginPageComponent reads that
    // hash back out after sign-in (@sneat/auth-ui login-page.component.ts) —
    // the round-trip preserves this route's full path (clubID included), so
    // no rsvp-express-style on-ramp fallback is needed here. Entered only
    // from the club-public page's Register button; on success it navigates
    // back to /club/:clubID with ?registered=1 (replaceUrl).
    path: 'club/:clubID/register',
    loadComponent: () =>
      import('@sneat/extension-kidsclub-shared').then(
        (m) => m.KidRegistrationFormComponent,
      ),
    canActivate: [AuthGuard],
    data: { authGuardPipe: () => redirectToLoginIfNotSignedIn },
  },
  {
    // Authenticated landing: lists the user's spaces. Unauthenticated visitors
    // are redirected to /login by the auth guard. Replaces the previous
    // redirectTo:'login', which bounced signed-in users back to the login page.
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./home/kidsclub-home-page.component').then(
        (m) => m.KidsclubHomePageComponent,
      ),
    canActivate: [AuthGuard],
    data: { authGuardPipe: () => redirectToLoginIfNotSignedIn },
  },
  {
    // Space-scoped routes host the template pages, mirroring sneat-app's
    // space/:spaceType/:spaceID mount point.
    path: 'space/:spaceType/:spaceID',
    loadChildren: () =>
      import('./space/kidsclub-space.routes').then((m) => m.templateSpaceRoutes),
  },
  {
    // Operator on-ramp: create a kids club. Entered from the home page's
    // "Open a club" button (and later the landing CTA, Task 11). Guarded like
    // /my; exits by redirecting to the created club's details page.
    path: 'new-club',
    loadComponent: () =>
      import('./new-club/new-club-page.component').then(
        (m) => m.NewClubPageComponent,
      ),
    canActivate: [AuthGuard],
    data: { title: 'Open a club', authGuardPipe: () => redirectToLoginIfNotSignedIn },
  },
  {
    // sneat-auth-menu-item navigates here on sign-out; mirror sneat-app and
    // redirect to the login page (where the sign-in form is shown).
    path: 'signed-out',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    // User profile (linked auth accounts, country). Linked from the side menu's
    // sneat-auth-menu-item "signed in as" row. Guarded like the home page.
    path: 'my',
    loadComponent: () =>
      import('./my/my-profile-page.component').then(
        (m) => m.MyProfilePageComponent,
      ),
    canActivate: [AuthGuard],
    data: { title: 'My profile', authGuardPipe: () => redirectToLoginIfNotSignedIn },
  },
];
