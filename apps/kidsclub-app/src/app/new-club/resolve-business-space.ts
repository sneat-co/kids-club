import { IUserRecord, IUserSpaceBrief } from '@sneat/auth-models';
import { zipMapBriefsWithIDs } from '@sneat/space-models';

// Task 9 space-type finding: @sneat/core's SpaceType union is
// 'family' | 'private' | 'company' | 'team' | 'parish' | 'educator' |
// 'realtor' | 'sport_club' | 'cohabit' | 'unknown' — there is no 'work'
// member. 'company' is the closest generic "business" bucket (vs the
// domain-specific 'educator' / 'realtor' / 'sport_club'), so it is used as
// the operator's business space type for kids clubs.
export const KIDSCLUB_BUSINESS_SPACE_TYPE: IUserSpaceBrief['type'] = 'company';

/**
 * Resolve the operator's **business** space for creating a kids club — a
 * club is created in the operator's business space, mirroring
 * rsvp-express's resolveFamilySpaceID (personal-celebration#ac:creates-in-family-space)
 * with the space type swapped from 'family' to 'company'.
 *
 * Selection rules:
 * - exactly one business space → use it;
 * - multiple business spaces → a **deterministic** default (lowest id) so
 *   the choice is stable across reloads (a richer picker is deferred);
 * - no business space → `null`, so the caller creates one via
 *   `POST spaces/create_space` rather than failing.
 */
export function resolveBusinessSpaceID(
  record?: IUserRecord | null,
): string | null {
  const businesses = (
    zipMapBriefsWithIDs<IUserSpaceBrief>(record?.spaces) ?? []
  ).filter((s) => s.brief.type === KIDSCLUB_BUSINESS_SPACE_TYPE);
  if (businesses.length === 0) {
    return null;
  }
  if (businesses.length === 1) {
    return businesses[0].id;
  }
  return [...businesses].sort((a, b) => a.id.localeCompare(b.id))[0].id;
}
