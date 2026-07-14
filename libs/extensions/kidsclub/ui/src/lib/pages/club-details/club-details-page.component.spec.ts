import { TestBed } from '@angular/core/testing';
import { KIDSCLUB_SERVICE, IRosterEntry } from '@sneat/extension-kidsclub-contract';
import { Observable, of, throwError } from 'rxjs';
import { ClubDetailsPageComponent } from './club-details-page.component';

// Task 9 (club-details): the page must derive the public URL from :clubID,
// load the roster on init, and distinguish loading/empty/error per states.md.
describe('ClubDetailsPageComponent', () => {
  function createFixture(kidsclubServiceMock: {
    getRoster: (spaceID: string, clubID: string) => Observable<IRosterEntry[]>;
  }) {
    TestBed.configureTestingModule({
      imports: [ClubDetailsPageComponent],
      providers: [{ provide: KIDSCLUB_SERVICE, useValue: kidsclubServiceMock }],
    });
    const fixture = TestBed.createComponent(ClubDetailsPageComponent);
    fixture.componentRef.setInput('spaceType', 'company');
    fixture.componentRef.setInput('spaceID', 's1');
    fixture.componentRef.setInput('clubID', 'c1');
    return fixture;
  }

  it('derives the public URL from the clubID route param and renders a QR code', () => {
    const fixture = createFixture({ getRoster: () => of([]) });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('https://kids-club.app/club/c1');
    expect(host.querySelector('qrcode')).toBeTruthy();
  });

  it('loads the roster for the space/club from the route params', () => {
    const getRoster = vi.fn(() => of([] as IRosterEntry[]));
    const fixture = createFixture({ getRoster });
    fixture.detectChanges();
    expect(getRoster).toHaveBeenCalledWith('s1', 'c1');
  });

  it('shows the roster empty state once the (empty) roster has loaded', () => {
    const fixture = createFixture({ getRoster: () => of([]) });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain(
      'No registrations yet — post the QR at your front desk',
    );
  });

  it('shows an error message when the roster fails to load', () => {
    const fixture = createFixture({
      getRoster: () => throwError(() => ({ error: { message: 'boom' } })),
    });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('boom');
  });
});
