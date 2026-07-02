import { KIDSCLUB_SERVICE } from '@sneat/extension-kidsclub-contract';
import { ListService } from './services';
import { provideKidsclubInternal } from './provide-kidsclub-internal';

describe('provideKidsclubInternal', () => {
  it('provides ListService and binds it to KIDSCLUB_SERVICE', () => {
    const providers = provideKidsclubInternal();
    expect(providers).toContain(ListService);
    expect(providers).toContainEqual({
      provide: KIDSCLUB_SERVICE,
      useExisting: ListService,
    });
  });
});
