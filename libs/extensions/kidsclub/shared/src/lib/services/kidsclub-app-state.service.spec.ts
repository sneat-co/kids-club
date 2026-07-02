import { KidsclubAppStateService } from './kidsclub-app-state.service';

// The shared lib's list-demo route/page specs were removed in Task 7 along
// with the template list demo. This exercises the one remaining
// lib-local service so `nx test ext-kidsclub-shared` keeps a real suite.
describe('KidsclubAppStateService', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to no collapsed groups and showWatched=true', () => {
    const service = new KidsclubAppStateService();
    expect(service.getAppState()).toEqual({
      collapsedGroups: [],
      showWatched: true,
    });
  });

  it('tracks collapsed groups by id, added and removed', () => {
    const service = new KidsclubAppStateService();
    service.setGroupCollapsed('g1', true);
    expect(service.getAppState().collapsedGroups).toEqual(['g1']);
    service.setGroupCollapsed('g1', false);
    expect(service.getAppState().collapsedGroups).toEqual([]);
  });

  it('persists showWatched across instances via localStorage', () => {
    new KidsclubAppStateService().setShowWatched(false);
    const service2 = new KidsclubAppStateService();
    expect(service2.getAppState().showWatched).toBe(false);
  });
});
