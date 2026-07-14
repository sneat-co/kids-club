import {
  MAX_CHILDREN,
  MAX_CHILD_AGE,
  birthYearOptions,
  emptyChild,
  emptyRegistrationForm,
  toRegistrationRequest,
  validateRegistration,
  type IRegistrationFormModel,
} from './kid-registration-form.model';

// These rules must byte-match the server's validateRegistration()
// (backend/kidsclub/handlers.go): 1-6 children, each child needs a name and
// a birthYear within [currentYear-21, currentYear], and emergency contact
// name+phone are required. Consent-checkbox-required has no server
// counterpart in validateRegistration (it's enforced via the 409
// acceptedConsentVersion check instead) but is a client-side rule of its
// own. One assert per rule per case, as flagged in the task brief.
const CURRENT_YEAR = 2026;

function validForm(): IRegistrationFormModel {
  return {
    children: [{ name: 'Alex', birthYear: 2018, allergies: '' }],
    emergencyContactName: 'Jamie Doe',
    emergencyContactPhone: '+1-555-0100',
    pickups: [],
    consentAccepted: true,
  };
}

describe('emptyChild', () => {
  it('returns a child row with a blank name, no birth year, and blank allergies', () => {
    expect(emptyChild()).toEqual({ name: '', birthYear: undefined, allergies: '' });
  });
});

describe('emptyRegistrationForm', () => {
  it('returns a form with exactly one empty child row', () => {
    expect(emptyRegistrationForm().children).toEqual([emptyChild()]);
  });

  it('returns a form with consent not yet accepted', () => {
    expect(emptyRegistrationForm().consentAccepted).toBe(false);
  });
});

describe('validateRegistration — children count (1-6)', () => {
  it('rejects zero children', () => {
    const form = { ...validForm(), children: [] };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain(
      'children must contain between 1 and 6 entries',
    );
  });

  it('rejects more than 6 children', () => {
    const child = { name: 'Kid', birthYear: 2018, allergies: '' };
    const form = { ...validForm(), children: Array(7).fill(child) };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain(
      'children must contain between 1 and 6 entries',
    );
  });

  it('accepts exactly 6 children (upper bound)', () => {
    const child = { name: 'Kid', birthYear: 2018, allergies: '' };
    const form = { ...validForm(), children: Array(6).fill(child) };
    expect(validateRegistration(form, CURRENT_YEAR)).not.toContain(
      'children must contain between 1 and 6 entries',
    );
  });

  it('accepts exactly 1 child (lower bound)', () => {
    expect(validateRegistration(validForm(), CURRENT_YEAR)).not.toContain(
      'children must contain between 1 and 6 entries',
    );
  });
});

describe('validateRegistration — child name required', () => {
  it('rejects a blank child name', () => {
    const form = { ...validForm(), children: [{ name: '', birthYear: 2018, allergies: '' }] };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain('each child requires a name');
  });

  it('rejects a whitespace-only child name', () => {
    const form = { ...validForm(), children: [{ name: '   ', birthYear: 2018, allergies: '' }] };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain('each child requires a name');
  });

  it('accepts a non-blank child name', () => {
    expect(validateRegistration(validForm(), CURRENT_YEAR)).not.toContain(
      'each child requires a name',
    );
  });
});

describe('validateRegistration — child birthYear within [currentYear-21, currentYear]', () => {
  it('rejects a birthYear older than currentYear-21', () => {
    const form = {
      ...validForm(),
      children: [{ name: 'Alex', birthYear: CURRENT_YEAR - 22, allergies: '' }],
    };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain('child birthYear is out of range');
  });

  it('rejects a birthYear after currentYear', () => {
    const form = {
      ...validForm(),
      children: [{ name: 'Alex', birthYear: CURRENT_YEAR + 1, allergies: '' }],
    };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain('child birthYear is out of range');
  });

  it('rejects an unset birthYear', () => {
    const form = {
      ...validForm(),
      children: [{ name: 'Alex', birthYear: undefined, allergies: '' }],
    };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain('child birthYear is out of range');
  });

  it('accepts birthYear at the currentYear-21 lower bound', () => {
    const form = {
      ...validForm(),
      children: [{ name: 'Alex', birthYear: CURRENT_YEAR - MAX_CHILD_AGE, allergies: '' }],
    };
    expect(validateRegistration(form, CURRENT_YEAR)).not.toContain(
      'child birthYear is out of range',
    );
  });

  it('accepts birthYear at the currentYear upper bound', () => {
    const form = {
      ...validForm(),
      children: [{ name: 'Alex', birthYear: CURRENT_YEAR, allergies: '' }],
    };
    expect(validateRegistration(form, CURRENT_YEAR)).not.toContain(
      'child birthYear is out of range',
    );
  });
});

describe('validateRegistration — emergency contact required', () => {
  it('rejects a blank emergencyContactName', () => {
    const form = { ...validForm(), emergencyContactName: '' };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain(
      'emergencyContactName is required',
    );
  });

  it('rejects a blank emergencyContactPhone', () => {
    const form = { ...validForm(), emergencyContactPhone: '  ' };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain(
      'emergencyContactPhone is required',
    );
  });

  it('accepts a non-blank emergency contact name and phone', () => {
    const errors = validateRegistration(validForm(), CURRENT_YEAR);
    expect(errors).not.toContain('emergencyContactName is required');
    expect(errors).not.toContain('emergencyContactPhone is required');
  });
});

describe('validateRegistration — consent checkbox required', () => {
  it('rejects an unaccepted consent checkbox', () => {
    const form = { ...validForm(), consentAccepted: false };
    expect(validateRegistration(form, CURRENT_YEAR)).toContain(
      'you must accept the consent to register',
    );
  });

  it('accepts an accepted consent checkbox', () => {
    expect(validateRegistration(validForm(), CURRENT_YEAR)).not.toContain(
      'you must accept the consent to register',
    );
  });
});

describe('validateRegistration — fully valid form', () => {
  it('returns no errors', () => {
    expect(validateRegistration(validForm(), CURRENT_YEAR)).toEqual([]);
  });
});

describe('birthYearOptions', () => {
  it('spans the full [currentYear-21, currentYear] valid range, newest first', () => {
    const years = birthYearOptions(CURRENT_YEAR);
    expect(years[0]).toBe(CURRENT_YEAR);
    expect(years[years.length - 1]).toBe(CURRENT_YEAR - MAX_CHILD_AGE);
    expect(years).toHaveLength(MAX_CHILD_AGE + 1);
  });
});

describe('toRegistrationRequest', () => {
  it('trims strings, drops empty allergies/gender, and stamps the accepted consent version', () => {
    const form: IRegistrationFormModel = {
      children: [{ name: '  Alex  ', birthYear: 2018, allergies: '  ' }],
      emergencyContactName: '  Jamie Doe  ',
      emergencyContactPhone: '  +1-555-0100  ',
      pickups: ['  Jamie Doe  ', '   '],
      consentAccepted: true,
    };
    const request = toRegistrationRequest(form, 'v1');
    expect(request).toEqual({
      children: [{ name: 'Alex', birthYear: 2018 }],
      emergencyContactName: 'Jamie Doe',
      emergencyContactPhone: '+1-555-0100',
      pickups: ['Jamie Doe'],
      acceptedConsentVersion: 'v1',
    });
  });

  it('keeps gender and allergies when present', () => {
    const form: IRegistrationFormModel = {
      children: [{ name: 'Sam', birthYear: 2016, gender: 'f', allergies: 'peanuts' }],
      emergencyContactName: 'Jamie Doe',
      emergencyContactPhone: '+1-555-0100',
      pickups: [],
      consentAccepted: true,
    };
    const request = toRegistrationRequest(form, 'v1');
    expect(request.children[0]).toEqual({
      name: 'Sam',
      birthYear: 2016,
      gender: 'f',
      allergies: 'peanuts',
    });
  });

  it('omits pickups entirely when none are non-blank', () => {
    const form = { ...validForm(), pickups: ['   '] };
    expect(toRegistrationRequest(form, 'v1').pickups).toBeUndefined();
  });
});

describe('MAX_CHILDREN', () => {
  it('is 6, matching the server cap', () => {
    expect(MAX_CHILDREN).toBe(6);
  });
});
