import { TestBed } from '@angular/core/testing';
import { KIDSCLUB_SERVICE } from '@sneat/extension-kidsclub-contract';
import { SneatApiService } from '@sneat/api';
import { provideKidsclub } from './provide-kidsclub';
import { KidsclubService } from './services/kidsclub.service';

describe('provideKidsclub', () => {
  it('binds KIDSCLUB_SERVICE to the concrete KidsclubService', () => {
    TestBed.configureTestingModule({
      providers: [
        ...provideKidsclub(),
        { provide: SneatApiService, useValue: {} },
      ],
    });

    const service = TestBed.inject(KIDSCLUB_SERVICE);
    expect(service).toBeInstanceOf(KidsclubService);
  });
});
