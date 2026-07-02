import { TestBed } from '@angular/core/testing';
import { KIDSCLUB_SERVICE } from '@sneat/extension-kidsclub-contract';
import { SneatApiService } from '@sneat/api';
import { provideKidsclubInternal } from './provide-kidsclub-internal';
import { KidsclubService } from './services/kidsclub.service';

describe('provideKidsclubInternal', () => {
  it('binds KIDSCLUB_SERVICE to the concrete KidsclubService', () => {
    TestBed.configureTestingModule({
      providers: [
        ...provideKidsclubInternal(),
        { provide: SneatApiService, useValue: {} },
      ],
    });

    const service = TestBed.inject(KIDSCLUB_SERVICE);
    expect(service).toBeInstanceOf(KidsclubService);
  });
});
