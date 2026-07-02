import {
  IChild,
  IConsentAcceptance,
  IRegistrationRequest,
  IRegistrationResponse,
  IRosterEntry,
} from './registration';

// Type-level + simple runtime shape checks. These exist to catch accidental
// drift from the Go wire contract (kids-club-contract/backend/dto4kidsclub/dto.go)
// — field names below must byte-match its json tags.
describe('registration DTOs', () => {
  it('accepts a minimal child (only required fields)', () => {
    const child: IChild = { name: 'Alex', birthYear: 2018 };
    expect(child.name).toBe('Alex');
    expect(child.birthYear).toBe(2018);
  });

  it('accepts a child with all optional fields', () => {
    const child: IChild = {
      name: 'Sam',
      birthYear: 2016,
      gender: 'f',
      allergies: 'peanuts',
    };
    expect(child.gender).toBe('f');
    expect(child.allergies).toBe('peanuts');
  });

  it('builds a well-formed registration request', () => {
    const request: IRegistrationRequest = {
      children: [{ name: 'Alex', birthYear: 2018 }],
      emergencyContactName: 'Jamie Doe',
      emergencyContactPhone: '+1-555-0100',
      pickups: ['Jamie Doe'],
      acceptedConsentVersion: 'v1',
    };
    expect(request.children).toHaveLength(1);
    expect(request.acceptedConsentVersion).toBe('v1');
  });

  it('builds a registration response with just an id', () => {
    const response: IRegistrationResponse = { id: 'reg1' };
    expect(response.id).toBe('reg1');
  });

  it('builds a roster entry mirroring the Go RosterEntry shape', () => {
    const consent: IConsentAcceptance = {
      version: 'v1',
      acceptedAt: '2026-07-02T00:00:00Z',
      byUID: 'uid1',
    };
    const entry: IRosterEntry = {
      id: 'reg1',
      children: [{ name: 'Alex', birthYear: 2018 }],
      emergencyContactName: 'Jamie Doe',
      emergencyContactPhone: '+1-555-0100',
      consent,
      createdAt: '2026-07-02T00:00:00Z',
    };
    expect(entry.consent.byUID).toBe('uid1');
    expect(entry.children[0].name).toBe('Alex');
  });
});
