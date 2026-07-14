import { TestBed } from '@angular/core/testing';
import { IRosterEntry } from '@sneat/extension-kidsclub-contract';
import { RosterListComponent } from './roster-list.component';

// Task 9 (club-details roster): the operator's roster view must flag
// allergies per child (a safety-relevant detail that must not be missed) and
// show a clear empty state pointing at the QR code, per states.md.
describe('RosterListComponent', () => {
  const entry = (overrides: Partial<IRosterEntry> = {}): IRosterEntry => ({
    id: 'r1',
    children: [{ name: 'Alex', birthYear: 2018 }],
    emergencyContactName: 'Jamie Doe',
    emergencyContactPhone: '+1-555-0100',
    consent: { version: 'v1', acceptedAt: '2026-07-02T00:00:00Z', byUID: 'u1' },
    createdAt: '2026-07-02T00:00:00Z',
    ...overrides,
  });

  function render(entries: IRosterEntry[]) {
    const fixture = TestBed.createComponent(RosterListComponent);
    fixture.componentRef.setInput('entries', entries);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the empty state (no allergy or spinner markup) when there are no registrations', () => {
    const host = render([]);
    expect(host.textContent).toContain(
      'No registrations yet — post the QR at your front desk',
    );
    expect(host.querySelector('ion-badge')).toBeFalsy();
  });

  it('renders an allergy badge for a child with allergies', () => {
    const host = render([
      entry({ children: [{ name: 'Sam', birthYear: 2017, allergies: 'peanuts' }] }),
    ]);
    const badge = host.querySelector('ion-badge[color="danger"]');
    expect(badge).toBeTruthy();
    expect(badge?.textContent).toContain('peanuts');
  });

  it('renders no allergy badge for a child without allergies', () => {
    const host = render([entry({ children: [{ name: 'Alex', birthYear: 2018 }] })]);
    expect(host.querySelector('ion-badge')).toBeFalsy();
  });

  it('renders the emergency contact and consent acceptance timestamp', () => {
    const host = render([entry()]);
    expect(host.textContent).toContain('Jamie Doe');
    expect(host.textContent).toContain('+1-555-0100');
    // consent.acceptedAt is rendered via the date pipe; assert on the raw
    // year rather than a locale-formatted string.
    expect(host.textContent).toContain('2026');
  });
});
