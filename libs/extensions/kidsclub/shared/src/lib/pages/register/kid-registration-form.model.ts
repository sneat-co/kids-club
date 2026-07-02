// Pure, TestBed-free validation/shaping logic for the parent registration
// form (Task 10). Kept separate from the component so the rules can be unit
// tested without Angular. These rules must byte-match the server's
// validateRegistration() in backend/kidsclub/handlers.go — keep the two in
// sync when either changes.
import type { IChild, IRegistrationRequest } from '@sneat/extension-kidsclub-contract';

/** Server cap on registrations.children (maxChildren in handlers.go). */
export const MAX_CHILDREN = 6;

/**
 * Server bound on a child's age: birthYear must be within
 * [currentYear-maxChildAge, currentYear] (maxChildAge in handlers.go).
 */
export const MAX_CHILD_AGE = 21;

// Editable form row for one child. Mirrors IChild but relaxes birthYear to
// `undefined` (no ion-select value chosen yet) and allergies to a plain
// string (always present, trimmed to '' on submit rather than omitted).
export interface IChildFormValue {
  name: string;
  birthYear: number | undefined;
  gender?: 'f' | 'm';
  allergies: string;
}

export interface IRegistrationFormModel {
  children: IChildFormValue[];
  emergencyContactName: string;
  emergencyContactPhone: string;
  pickups: string[];
  consentAccepted: boolean;
}

/** A single blank child row, used for the form's initial row and "Add child". */
export function emptyChild(): IChildFormValue {
  return { name: '', birthYear: undefined, allergies: '' };
}

/** A blank registration form: one empty child row, consent not yet accepted. */
export function emptyRegistrationForm(): IRegistrationFormModel {
  return {
    children: [emptyChild()],
    emergencyContactName: '',
    emergencyContactPhone: '',
    pickups: [],
    consentAccepted: false,
  };
}

/**
 * Applies the client-side mirror of the server's registration rules and
 * returns every violated rule's message (empty array = valid). Message
 * text for the server-shared rules matches validateRegistration() in
 * handlers.go verbatim, so a 400 response's message (should the two ever
 * drift) reads as one of these same strings. consentAccepted has no server
 * counterpart in validateRegistration — the server instead 409s when
 * acceptedConsentVersion doesn't match the club's current version — but
 * requiring the checkbox client-side keeps the parent from submitting
 * without ever having seen the waiver.
 */
export function validateRegistration(
  form: IRegistrationFormModel,
  currentYear: number = new Date().getFullYear(),
): string[] {
  const errors: string[] = [];
  const minBirthYear = currentYear - MAX_CHILD_AGE;

  if (form.children.length < 1 || form.children.length > MAX_CHILDREN) {
    errors.push('children must contain between 1 and 6 entries');
  }
  if (form.children.some((c) => !c.name.trim())) {
    errors.push('each child requires a name');
  }
  if (
    form.children.some(
      (c) =>
        c.birthYear === undefined || c.birthYear < minBirthYear || c.birthYear > currentYear,
    )
  ) {
    errors.push('child birthYear is out of range');
  }
  if (!form.emergencyContactName.trim()) {
    errors.push('emergencyContactName is required');
  }
  if (!form.emergencyContactPhone.trim()) {
    errors.push('emergencyContactPhone is required');
  }
  if (!form.consentAccepted) {
    errors.push('you must accept the consent to register');
  }
  return errors;
}

/**
 * Birth years selectable in the child's ion-select, newest first, spanning
 * the full server-valid range [currentYear-21, currentYear] (22 entries) so
 * every value validateRegistration() accepts is actually choosable.
 */
export function birthYearOptions(
  currentYear: number = new Date().getFullYear(),
): number[] {
  return Array.from({ length: MAX_CHILD_AGE + 1 }, (_, i) => currentYear - i);
}

/**
 * Shapes a validated form into the wire IRegistrationRequest: trims strings,
 * drops blank optional fields (allergies, gender, pickups), and stamps
 * acceptedConsentVersion with the club's current consent version. Callers
 * must run validateRegistration() first — this does not re-validate.
 */
export function toRegistrationRequest(
  form: IRegistrationFormModel,
  consentVersion: string,
): IRegistrationRequest {
  const pickups = form.pickups.map((p) => p.trim()).filter((p) => p.length > 0);
  return {
    children: form.children.map((c): IChild => {
      const child: IChild = { name: c.name.trim(), birthYear: c.birthYear as number };
      if (c.gender) {
        child.gender = c.gender;
      }
      if (c.allergies.trim()) {
        child.allergies = c.allergies.trim();
      }
      return child;
    }),
    emergencyContactName: form.emergencyContactName.trim(),
    emergencyContactPhone: form.emergencyContactPhone.trim(),
    ...(pickups.length > 0 ? { pickups } : {}),
    acceptedConsentVersion: consentVersion,
  };
}
