import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { getStandardSneatProviders } from '@sneat/app';
import { SneatUserService } from '@sneat/auth-core';
import { KIDSCLUB_SERVICE } from '@sneat/extension-kidsclub-contract';
import { SpaceService } from '@sneat/space-services';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { kidsclubAppEnvironmentConfig } from '../../environments/environment';
import { NewClubPageComponent } from './new-club-page.component';

// Renders the new-club form with the app's real provider set so the embedded
// DI chain (SpaceService, SneatUserService, KIDSCLUB_SERVICE) resolves (catches
// a missing provider that would only surface at runtime as NG0201), and checks
// the submit button starts disabled until the required fields are filled.
describe('NewClubPageComponent', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [NewClubPageComponent],
      providers: [
        ...getStandardSneatProviders(kidsclubAppEnvironmentConfig),
        provideRouter([]),
        { provide: KIDSCLUB_SERVICE, useValue: {} },
      ],
    }),
  );

  it('renders the form (all DI resolves, no NG0201)', () => {
    const fixture = TestBed.createComponent(NewClubPageComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('ion-input')).toBeTruthy();
  });

  it('disables submit until a title and consent text are present', () => {
    const fixture = TestBed.createComponent(NewClubPageComponent);
    const component = fixture.componentInstance;
    expect(component['canSubmit']).toBe(false);
    component['title'] = 'Sunny Days';
    expect(component['canSubmit']).toBe(true);
  });

  it('requires a custom venue name when "Other" is selected', () => {
    const fixture = TestBed.createComponent(NewClubPageComponent);
    const component = fixture.componentInstance;
    component['title'] = 'Sunny Days';
    component['venuePreset'] = component['otherVenue'];
    expect(component['canSubmit']).toBe(false);
    component['customVenue'] = 'Riverside Hall';
    expect(component['canSubmit']).toBe(true);
  });
});

// Submit-flow tests (Task 9 review gap): drive the page off a faked
// SneatUserService.userState — the same technique rsvp-express's
// new-occasion-page.component.spec.ts uses for its on-ramp — and spy on
// KIDSCLUB_SERVICE / SpaceService (the latter is provided at the component
// level, see the note above, so it's swapped via TestBed.overrideComponent,
// mirroring HappeningSlotModalComponent's spec in sneat-libs) to assert the
// create -> navigate hand-off and its error path.
function setupSubmitFlow(
  userState: unknown,
  createClub: ReturnType<typeof vi.fn>,
  createSpace: ReturnType<typeof vi.fn> = vi.fn().mockReturnValue(of({ id: 'space1' })),
) {
  const userState$ = new BehaviorSubject<unknown>(userState);
  TestBed.configureTestingModule({
    imports: [NewClubPageComponent],
    providers: [
      provideRouter([]),
      {
        provide: SneatUserService,
        useValue: { userState: userState$, currentUserID: 'u1' },
      },
      { provide: KIDSCLUB_SERVICE, useValue: { createClub } },
    ],
  }).overrideComponent(NewClubPageComponent, {
    set: { providers: [{ provide: SpaceService, useValue: { createSpace } }] },
  });
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(NewClubPageComponent);
  fixture.detectChanges();
  return { fixture, navigate, createClub, createSpace };
}

const operatorWithBusinessSpace = {
  status: 'authenticated',
  user: { uid: 'u1', isAnonymous: false, emailVerified: true, providerData: [] },
  record: {
    title: 'Test Operator',
    spaces: { s1: { title: 'My Biz', type: 'company', roles: ['creator'] } },
  },
};

const operatorWithNoSpace = {
  status: 'authenticated',
  user: { uid: 'u1', isAnonymous: false, emailVerified: true, providerData: [] },
  record: { title: 'Test Operator', spaces: {} },
};

describe('NewClubPageComponent submit()', () => {
  afterEach(() => TestBed.resetTestingModule());

  it("creates the club in the operator's business space and navigates to its details page", async () => {
    const createClub = vi
      .fn()
      .mockReturnValue(of({ id: 'club1', publicPath: '/c/club1' }));
    const { fixture, navigate } = setupSubmitFlow(
      operatorWithBusinessSpace,
      createClub,
    );
    const component = fixture.componentInstance;
    component['title'] = 'Sunny Days';
    await component['submit']();
    expect(createClub).toHaveBeenCalledWith(
      's1',
      expect.objectContaining({ title: 'Sunny Days' }),
    );
    expect(navigate).toHaveBeenCalledWith(
      ['/space', 'company', 's1', 'clubs', 'club1'],
      { replaceUrl: true },
    );
  });

  it('surfaces an inline error and re-enables submit when createClub fails, without navigating', async () => {
    const createClub = vi
      .fn()
      .mockReturnValue(throwError(() => ({ error: { message: 'Boom' } })));
    const { fixture, navigate } = setupSubmitFlow(
      operatorWithBusinessSpace,
      createClub,
    );
    const component = fixture.componentInstance;
    component['title'] = 'Sunny Days';
    await component['submit']();
    expect(navigate).not.toHaveBeenCalled();
    expect(component['error']()).toBe('Boom');
    expect(component['submitting']()).toBe(false);
  });

  it('creates a business space first when the operator has none, then creates the club in it', async () => {
    const createClub = vi
      .fn()
      .mockReturnValue(of({ id: 'club2', publicPath: '/c/club2' }));
    const createSpace = vi.fn().mockReturnValue(of({ id: 'newSpace' }));
    const { fixture, navigate } = setupSubmitFlow(
      operatorWithNoSpace,
      createClub,
      createSpace,
    );
    const component = fixture.componentInstance;
    component['title'] = 'Sunny Days';
    await component['submit']();
    expect(createSpace).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'company', title: 'Sunny Days' }),
    );
    expect(createClub).toHaveBeenCalledWith('newSpace', expect.anything());
    expect(navigate).toHaveBeenCalledWith(
      ['/space', 'company', 'newSpace', 'clubs', 'club2'],
      { replaceUrl: true },
    );
  });
});
