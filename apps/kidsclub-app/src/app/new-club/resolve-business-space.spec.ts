import { IUserRecord, IUserSpaceBrief } from '@sneat/auth-models';
import {
  KIDSCLUB_BUSINESS_SPACE_TYPE,
  resolveBusinessSpaceID,
} from './resolve-business-space';

// Task 9 (operator on-ramp): creating a club must resolve the operator's
// business space deterministically, and never dead-end when there isn't one
// yet (the caller creates one via spaces/create_space instead of failing).
// Ported from rsvp-express's resolveFamilySpaceID (same selection rules),
// swapped from 'family' to the business space type.
describe('resolveBusinessSpaceID', () => {
  const brief = (type: IUserSpaceBrief['type']): IUserSpaceBrief => ({
    title: `${type} space`,
    type,
    roles: ['creator'],
    userContactID: 'c1',
  });
  const record = (spaces: Record<string, IUserSpaceBrief>): IUserRecord =>
    ({ title: 'Test User', spaces }) as IUserRecord;

  it('returns null when the user has no spaces at all', () => {
    expect(resolveBusinessSpaceID(null)).toBeNull();
    expect(resolveBusinessSpaceID(undefined)).toBeNull();
    expect(resolveBusinessSpaceID(record({}))).toBeNull();
  });

  it('returns null when the user has spaces but none are business spaces', () => {
    expect(
      resolveBusinessSpaceID(record({ f1: brief('family'), t1: brief('team') })),
    ).toBeNull();
  });

  it('returns the single business space id, ignoring non-business spaces', () => {
    expect(
      resolveBusinessSpaceID(
        record({
          s1: brief(KIDSCLUB_BUSINESS_SPACE_TYPE),
          f1: brief('family'),
        }),
      ),
    ).toBe('s1');
  });

  it('returns a deterministic default (lowest id) among multiple business spaces', () => {
    expect(
      resolveBusinessSpaceID(
        record({
          sB: brief(KIDSCLUB_BUSINESS_SPACE_TYPE),
          sA: brief(KIDSCLUB_BUSINESS_SPACE_TYPE),
        }),
      ),
    ).toBe('sA');
  });
});
