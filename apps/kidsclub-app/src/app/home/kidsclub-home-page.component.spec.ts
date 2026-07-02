import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { getStandardSneatProviders } from '@sneat/app';
import { SneatUserService } from '@sneat/auth-core';
import { BehaviorSubject } from 'rxjs';
import { kidsclubAppEnvironmentConfig } from '../../environments/environment';
import { KidsclubHomePageComponent } from './kidsclub-home-page.component';

// Renders the home page for an AUTHENTICATED user who HAS spaces, so the
// embedded SpacesCard -> SpacesList chain is actually constructed. That chain
// needs SpaceService + UserRequiredFieldsService, which only surface at runtime
// as NG0201 ("Failed to navigate back to /") — not at build time. A home-page
// spec with the default (signed-out) user does NOT render the list and would
// miss this, so we inject a user-with-spaces here.
describe('KidsclubHomePageComponent', () => {
  const userState$ = new BehaviorSubject<unknown>({
    status: 'authenticated',
    user: { uid: 'u1', isAnonymous: false, emailVerified: true, providerData: [] },
    record: {
      title: 'Test User',
      spaces: { s1: { title: 'Family', type: 'family', roles: ['creator'] } },
    },
  });

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [KidsclubHomePageComponent],
      providers: [
        ...getStandardSneatProviders(kidsclubAppEnvironmentConfig),
        provideRouter([]),
        // Override after the spread so the card sees a user with spaces.
        {
          provide: SneatUserService,
          useValue: { userState: userState$, currentUserID: 'u1' },
        },
      ],
    }),
  );

  it('renders the spaces list for a user with spaces (all DI resolves, no NG0201)', () => {
    const fixture = TestBed.createComponent(KidsclubHomePageComponent);
    // detectChanges constructs the embedded SpacesListComponent; if a provider
    // (SpaceService / UserRequiredFieldsService) is missing this throws NG0201.
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('sneat-spaces-card')).toBeTruthy();
    expect(host.querySelector('sneat-spaces-list')).toBeTruthy();
  });

  it('links "Open a club" to the /new-club on-ramp (Task 9 entry point)', () => {
    const fixture = TestBed.createComponent(KidsclubHomePageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector('ion-button[routerLink="/new-club"]');
    expect(button).toBeTruthy();
  });
});
