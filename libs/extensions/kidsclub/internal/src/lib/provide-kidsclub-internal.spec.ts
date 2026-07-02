import { provideKidsclubInternal } from './provide-kidsclub-internal';

// TEMPORARY (Task 7): the template's ListService (which bound KIDSCLUB_SERVICE)
// was deleted along with the list demo. Task 8 re-adds the KIDSCLUB_SERVICE
// binding once the concrete KidsclubService exists.
describe('provideKidsclubInternal', () => {
  it('returns no providers until Task 8 binds the concrete KidsclubService', () => {
    const providers = provideKidsclubInternal();
    expect(providers).toEqual([]);
  });
});
