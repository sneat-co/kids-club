import { Route } from '@angular/router';
import { templateSpaceRoutes } from './kidsclub-space.routes';

// Task 9: the space shell must provide the space-context params and mount
// club-details at clubs/:clubID, so the new-club create redirect and any
// direct link to a club's details page resolve.
describe('templateSpaceRoutes', () => {
  const shell = templateSpaceRoutes[0];
  const children = shell.children ?? [];

  it('provides SpaceComponentBaseParams to resolve the active space', () => {
    expect(shell.providers).toBeDefined();
    expect(shell.providers?.length).toBeGreaterThan(0);
  });

  it('mounts the kidsclub space menu into the menu outlet', () => {
    const menu = children.find((r: Route) => r.outlet === 'menu');
    expect(menu).toBeDefined();
  });

  it('mounts ClubDetailsPageComponent at clubs/:clubID', async () => {
    const clubDetails = children.find((r: Route) => r.path === 'clubs/:clubID');
    const cmp = await clubDetails?.loadComponent?.();
    expect((cmp as any)?.name).toContain('ClubDetailsPageComponent');
  });
});
