import { sessionIsStaff } from '@/team/staff-session';
import { resolveLocale, type Locale } from '@/i18n/config';
import type { AuthMeVendorResponse } from '@/types/api';

/**
 * The language picked by hand (`LanguageSwitcher`) that the account does not
 * have yet, or `null` when there is nothing to save.
 *
 * The server writes to a vendor in their profile's `preferred_language`, and a
 * new account starts in English — so without this a vendor who signed up in
 * French gets their WhatsApp code in English.
 *
 * ⛔ Only for a session that is certainly the owner's. A team member's
 * `role_entity` is the BUSINESS, so their pick would change the owner's
 * language; "cannot tell" (`null`) counts as a team member here.
 */
export function unsavedLanguagePick(
    session: AuthMeVendorResponse | null,
    picked: Locale | null,
): Locale | null {
    if (!session || !picked || sessionIsStaff(session) !== false) return null;
    return picked === resolveLocale(session.role_entity.preferred_language) ? null : picked;
}
