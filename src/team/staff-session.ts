import type { AuthMeVendorResponse } from '@/types/api';

/**
 * Whether a session is a team member's, known from the session alone.
 *
 * A staff session's `role_entity` is the BUSINESS, whose `user_id` is the
 * owner's account, while `user` is the person signed in. An owner's session has
 * the two equal. So the app knows a staff session from the first render — long
 * before `GET /me/team-context` answers — and never shows a team member the
 * owner's screens while it waits (which would fire requests that can only be
 * refused). `null` when the session does not carry both ids: then the app
 * waits for the team context as before.
 */
export function sessionIsStaff(session: Pick<AuthMeVendorResponse, 'user' | 'role_entity'> | null | undefined): boolean | null {
  const owner = session?.role_entity?.user_id;
  const person = session?.user?._id;
  if (!owner || !person) return null;
  return String(owner) !== String(person);
}

/**
 * The same answer for code outside React — kept in step by
 * `TeamContextProvider`. Read by `onboardingService.updateProfile`, which must
 * never send the owner's fields from a staff session.
 */
let staff = false;

export function setStaffSessionFlag(value: boolean): void {
  staff = value;
}

export function isStaffSessionFlag(): boolean {
  return staff;
}

/**
 * Fields of `PATCH /api/vendor/profile` only the owner may write (backend
 * `PROFILE_OWNER_ONLY`). A staff session sending any of them is refused whole
 * (`403 AUTH_TEAM_PERMISSION_FORBIDDEN`, `details.required: "owner"`).
 */
export const OWNER_ONLY_PROFILE_FIELDS = ['payout_details', 'kyc_details', 'notificationPreferences'] as const;
