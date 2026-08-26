import { sneatAuthGuard } from '@sneat/auth-core';
import { appRoutes } from './app.routes';

describe('appRoutes', () => {
  it('serves an authenticated home component at the root path', () => {
    const root = appRoutes.find((r) => r.path === '');
    expect(root?.pathMatch).toBe('full');
    // Root must render a landing component, NOT redirect to login (which would
    // bounce signed-in users straight back to the login page).
    expect(root?.redirectTo).toBeUndefined();
    expect(typeof root?.loadComponent).toBe('function');
  });

  it('guards the root path so unauthenticated users go to login', () => {
    const root = appRoutes.find((r) => r.path === '');
    expect(root?.canActivate?.length).toBeGreaterThan(0);
    expect(root?.canActivate?.[0]).toBe(sneatAuthGuard);
  });

  it('mounts the space-scoped routes lazily', () => {
    const space = appRoutes.find(
      (r) => r.path === 'space/:spaceType/:spaceID',
    );
    expect(space).toBeDefined();
    expect(typeof space?.loadChildren).toBe('function');
  });

  it('serves the public club page with no auth guard (Task 10)', () => {
    const clubPublic = appRoutes.find((r) => r.path === 'club/:clubID');
    expect(clubPublic).toBeDefined();
    expect(typeof clubPublic?.loadComponent).toBe('function');
    // Must be reachable by an anonymous visitor scanning the QR code — no
    // canActivate/auth guard at all, not even an unguarded pipe.
    expect(clubPublic?.canActivate).toBeUndefined();
  });

  it('guards the registration form route so unauthenticated visitors go to login', () => {
    const register = appRoutes.find((r) => r.path === 'club/:clubID/register');
    expect(register).toBeDefined();
    expect(typeof register?.loadComponent).toBe('function');
    expect(register?.canActivate?.length).toBeGreaterThan(0);
    expect(register?.canActivate?.[0]).toBe(sneatAuthGuard);
  });
});
