import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { KIDSCLUB_SERVICE, IClubPublic } from '@sneat/extension-kidsclub-contract';
import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ClubPublicPageComponent } from './club-public-page.component';

// Task 10 (club-public): the public entry point of the parent flow. No auth
// — getClubPublic() must be called with just the clubID route param, and the
// page must distinguish loading/error/loaded per states.md, plus toggle
// between the Register button and a success banner based on ?registered=1.
describe('ClubPublicPageComponent', () => {
  function createFixture(kidsclubServiceMock: {
    getClubPublic: (clubID: string) => Observable<IClubPublic>;
  }) {
    TestBed.configureTestingModule({
      imports: [ClubPublicPageComponent],
      providers: [
        provideRouter([]),
        { provide: KIDSCLUB_SERVICE, useValue: kidsclubServiceMock },
      ],
    });
    const fixture = TestBed.createComponent(ClubPublicPageComponent);
    fixture.componentRef.setInput('clubID', 'c1');
    return fixture;
  }

  const club: IClubPublic = {
    id: 'c1',
    title: 'Sunny Days',
    venue: 'Community center',
    consentVersion: 'v1',
    consentText: 'I consent to my child taking part in this club.',
  };

  it('shows a loading state before the club arrives', () => {
    // A Subject that hasn't emitted yet keeps getClubPublic() pending across
    // detectChanges, so the loading card is actually rendered (not just
    // inferred from the signal before ngOnInit runs).
    const club$ = new Subject<IClubPublic>();
    const fixture = createFixture({ getClubPublic: () => club$.asObservable() });
    fixture.detectChanges();
    expect(fixture.componentInstance['club']()).toBeUndefined();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Loading…');
  });

  it('calls getClubPublic with the clubID route param', () => {
    const getClubPublic = vi.fn(() => of(club));
    const fixture = createFixture({ getClubPublic });
    fixture.detectChanges();
    expect(getClubPublic).toHaveBeenCalledWith('c1');
  });

  it('renders the club title and venue once loaded', () => {
    const fixture = createFixture({ getClubPublic: () => of(club) });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Sunny Days');
    expect(host.textContent).toContain('Community center');
  });

  it('shows an error message when the club fails to load (e.g. not found)', () => {
    const fixture = createFixture({
      getClubPublic: () => throwError(() => ({ error: { message: 'club not found' } })),
    });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('club not found');
  });

  it('shows the Register button (not the success banner) when not just registered', () => {
    const fixture = createFixture({ getClubPublic: () => of(club) });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Register your child');
    expect(host.textContent).not.toContain("You're registered");
  });

  it('navigates to the register route when the Register button is clicked', () => {
    const fixture = createFixture({ getClubPublic: () => of(club) });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    fixture.componentInstance['goToRegister']();
    expect(navigate).toHaveBeenCalledWith(['/club', 'c1', 'register']);
  });

  it('shows a success banner instead of the Register button when ?registered=1', () => {
    TestBed.configureTestingModule({
      imports: [ClubPublicPageComponent],
      providers: [
        provideRouter([]),
        { provide: KIDSCLUB_SERVICE, useValue: { getClubPublic: () => of(club) } },
      ],
    });
    const fixture = TestBed.createComponent(ClubPublicPageComponent);
    fixture.componentRef.setInput('clubID', 'c1');
    fixture.componentRef.setInput('registered', '1');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain("You're registered");
    expect(host.textContent).not.toContain('Register your child');
  });
});
