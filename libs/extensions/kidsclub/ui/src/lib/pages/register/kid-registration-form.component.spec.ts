import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { KIDSCLUB_SERVICE, IClubPublic } from '@sneat/extension-kidsclub-contract';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { KidRegistrationFormComponent } from './kid-registration-form.component';

// Task 10 (register form): loads the club (for consentVersion/consentText),
// enforces the add/remove child bounds (1-6), and on submit shapes the form
// via toRegistrationRequest() before calling register(). Success hands off
// to /club/:clubID?registered=1 (replaceUrl); 400/409 stay on the page with
// visible feedback — no silent failure (states.md/flows.md).
describe('KidRegistrationFormComponent', () => {
  const club: IClubPublic = {
    id: 'c1',
    title: 'Sunny Days',
    consentVersion: 'v1',
    consentText: 'I consent to my child taking part in this club.',
  };

  function setup(
    getClubPublic: ReturnType<typeof vi.fn> = vi.fn(() => of(club)),
    register: ReturnType<typeof vi.fn> = vi.fn(),
  ) {
    TestBed.configureTestingModule({
      imports: [KidRegistrationFormComponent],
      providers: [
        provideRouter([]),
        { provide: KIDSCLUB_SERVICE, useValue: { getClubPublic, register } },
      ],
    });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(KidRegistrationFormComponent);
    fixture.componentRef.setInput('clubID', 'c1');
    fixture.detectChanges();
    return { fixture, navigate, getClubPublic, register };
  }

  function fillValidForm(component: KidRegistrationFormComponent) {
    component['updateChild'](0, { name: 'Alex', birthYear: 2018 });
    component['setEmergencyContactName']('Jamie Doe');
    component['setEmergencyContactPhone']('+1-555-0100');
    component['setConsentAccepted'](true);
  }

  it('loads the club for the clubID route param on init', () => {
    const { getClubPublic } = setup();
    expect(getClubPublic).toHaveBeenCalledWith('c1');
  });

  it('starts with exactly one child row', () => {
    const { fixture } = setup();
    expect(fixture.componentInstance['form']().children).toHaveLength(1);
  });

  it('accepts only supported gender segment values', () => {
    const { fixture } = setup();
    const component = fixture.componentInstance;
    component['updateChildGender'](0, 'f');
    expect(component['form']().children[0].gender).toBe('f');

    component['updateChildGender'](0, 'unexpected');
    expect(component['form']().children[0].gender).toBe('f');
  });

  it('adds child rows up to the 6-child cap and then refuses', () => {
    const { fixture } = setup();
    const component = fixture.componentInstance;
    for (let i = 0; i < 10; i++) {
      component['addChild']();
    }
    expect(component['form']().children).toHaveLength(6);
    expect(component['canAddChild']()).toBe(false);
  });

  it('removes a child row but refuses to go below 1', () => {
    const { fixture } = setup();
    const component = fixture.componentInstance;
    component['removeChild'](0);
    expect(component['form']().children).toHaveLength(1);
    expect(component['canRemoveChild']()).toBe(false);
  });

  it('disables submit until the form is fully valid', () => {
    const { fixture } = setup();
    const component = fixture.componentInstance;
    expect(component['canSubmit']()).toBe(false);
    fillValidForm(component);
    expect(component['canSubmit']()).toBe(true);
  });

  it('submits the shaped request (with the club consentVersion stamped) and navigates back with ?registered=1', async () => {
    const register = vi.fn().mockReturnValue(of({ id: 'reg1' }));
    const { fixture, navigate } = setup(vi.fn(() => of(club)), register);
    const component = fixture.componentInstance;
    fillValidForm(component);
    await component['submit']();
    expect(register).toHaveBeenCalledWith('c1', {
      children: [{ name: 'Alex', birthYear: 2018 }],
      emergencyContactName: 'Jamie Doe',
      emergencyContactPhone: '+1-555-0100',
      acceptedConsentVersion: 'v1',
    });
    expect(navigate).toHaveBeenCalledWith(['/club', 'c1'], {
      queryParams: { registered: 1 },
      replaceUrl: true,
    });
  });

  it('shows the server-returned message on a 400 without navigating', async () => {
    const register = vi
      .fn()
      .mockReturnValue(throwError(() => ({ status: 400, error: { message: 'each child requires a name' } })));
    const { fixture, navigate } = setup(vi.fn(() => of(club)), register);
    const component = fixture.componentInstance;
    fillValidForm(component);
    await component['submit']();
    expect(navigate).not.toHaveBeenCalled();
    expect(component['submitErrors']()).toEqual(['each child requires a name']);
    expect(component['submitting']()).toBe(false);
  });

  it('on a 409 (consent version changed), reloads the club, resets consent, and does not navigate', async () => {
    const updatedClub: IClubPublic = { ...club, consentVersion: 'v2', consentText: 'Updated waiver text.' };
    const getClubPublic = vi
      .fn()
      .mockReturnValueOnce(of(club))
      .mockReturnValueOnce(of(updatedClub));
    const register = vi.fn().mockReturnValue(throwError(() => ({ status: 409, error: { message: 'conflict' } })));
    const { fixture, navigate } = setup(getClubPublic, register);
    const component = fixture.componentInstance;
    fillValidForm(component);
    await component['submit']();
    expect(navigate).not.toHaveBeenCalled();
    expect(getClubPublic).toHaveBeenCalledTimes(2);
    expect(component['club']()).toEqual(updatedClub);
    expect(component['form']().consentAccepted).toBe(false);
    expect(component['submitErrors']().length).toBeGreaterThan(0);
  });

  it('on a 409, keeps the filled-in form rendered while the club refreshes in place, then lets retry use the new consentVersion', async () => {
    const updatedClub: IClubPublic = {
      ...club,
      consentVersion: 'v2',
      consentText: 'Updated waiver text.',
    };
    const refresh$ = new Subject<IClubPublic>();
    const getClubPublic = vi
      .fn()
      .mockReturnValueOnce(of(club))
      .mockReturnValueOnce(refresh$.asObservable());
    const register = vi
      .fn()
      .mockReturnValueOnce(
        throwError(() => ({ status: 409, error: { message: 'conflict' } })),
      )
      .mockReturnValueOnce(of({ id: 'reg1' }));
    const { fixture, navigate } = setup(getClubPublic, register);
    const component = fixture.componentInstance;
    fillValidForm(component);

    await component['submit']();
    fixture.detectChanges();

    // The refresh is still in flight (refresh$ hasn't emitted) — the form
    // and its typed-in data must still be on screen, not swapped for a
    // "Loading…" card, and the submit error must remain visible.
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Loading…');
    expect(host.querySelectorAll('ion-item-divider').length).toBeGreaterThan(0);
    expect(component['form']().children[0].name).toBe('Alex');
    expect(component['form']().consentAccepted).toBe(false);
    expect(component['submitErrors']().length).toBeGreaterThan(0);
    expect(component['club']()).toEqual(club); // stale club, not undefined

    refresh$.next(updatedClub);
    refresh$.complete();
    fixture.detectChanges();

    expect(component['club']()).toEqual(updatedClub);

    // Retry: re-accept consent and resubmit — must stamp the NEW consentVersion.
    component['setConsentAccepted'](true);
    await component['submit']();
    expect(register).toHaveBeenLastCalledWith(
      'c1',
      expect.objectContaining({ acceptedConsentVersion: 'v2' }),
    );
    expect(navigate).toHaveBeenCalled();
  });

  it('on a 409 followed by a refresh failure, keeps the form rendered and shows the refresh error inline', async () => {
    const getClubPublic = vi
      .fn()
      .mockReturnValueOnce(of(club))
      .mockReturnValueOnce(throwError(() => ({ error: { message: 'network hiccup' } })));
    const register = vi
      .fn()
      .mockReturnValue(throwError(() => ({ status: 409, error: { message: 'conflict' } })));
    const { fixture, navigate } = setup(getClubPublic, register);
    const component = fixture.componentInstance;
    fillValidForm(component);

    await component['submit']();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Loading…');
    expect(host.querySelectorAll('ion-item-divider').length).toBeGreaterThan(0);
    expect(component['club']()).toEqual(club); // stale club retained, not lost
    expect(component['submitErrors']()).toContain('network hiccup');
    expect(navigate).not.toHaveBeenCalled();
  });
});
