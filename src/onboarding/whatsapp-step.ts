/**
 * The rules of the "Confirm your WhatsApp number" step — the first part of
 * onboarding. See api-doc/vendor/FRONTEND-CHANGELOG-onboarding-whatsapp.md.
 *
 * Pure (apart from the session-storage note at the bottom) so
 * `npm run onboarding:verify` can run every case; the screen is
 * `steps/ConfirmWhatsApp.tsx` and the state lives in `OnboardingProvider`.
 *
 * The step has no number of its own: `onboarding_step` still runs 1–4 and this
 * comes before whichever of them is current. A service provider has no steps at
 * all (`onboarding_step` is 0) and is asked in front of their dashboard.
 */
import { sessionIsStaff } from '@/team/staff-session';
import { vendorKindOf, type VendorKind } from '@/lib/vendorKind';
import { ApiError, type AuthMeVendorResponse, type OnboardingPhoneStatus } from '@/types/api';

export type WhatsAppStep =
    /** The number may need confirming; the server is being asked. */
    | { state: 'checking' }
    /** Show the screen, with a "Later" button or without one. */
    | { state: 'show'; canPostpone: boolean }
    /** Nothing to ask. */
    | { state: 'clear' };

export const WHATSAPP_STEP_CLEAR: WhatsAppStep = { state: 'clear' };

/** `error.code` of a refused onboarding step or listing submission. */
const UNVERIFIED_CODE = 'ONBOARDING_PHONE_UNVERIFIED';

/**
 * Where a session starts, before the server has said anything.
 *
 * ⚠ **A team member is never asked.** Their session's `role_entity` is the
 * business, while the code goes to the number of whoever is signed in — so a
 * member would confirm their own phone and the business would stay unconfirmed.
 */
export function initialWhatsAppStep(
    session: AuthMeVendorResponse | null,
    postponed: boolean,
): WhatsAppStep {
    if (!session || postponed || sessionIsStaff(session) === true) return WHATSAPP_STEP_CLEAR;
    const { onboarding_step, phone_verified } = session.role_entity;
    // The same flag the server decides on, so a confirmed number costs no request.
    if (phone_verified === true) return WHATSAPP_STEP_CLEAR;
    const stillOnboarding = onboarding_step !== 0 || vendorKindOf(session) === 'provider';
    return stillOnboarding ? { state: 'checking' } : WHATSAPP_STEP_CLEAR;
}

/**
 * Whether "Later" is offered.
 *
 * A seller loses it once the server requires the number: every onboarding step
 * would be refused anyway. A service provider always keeps it (owner decision,
 * 2026-12-26, softer than the brief): the server only refuses to submit a
 * listing, and without "Later" they would be shut out of their leads, billing
 * and tickets as well. The next submission simply opens the screen again.
 */
export function canPostponeWhatsAppStep(required: boolean, kind: VendorKind): boolean {
    return !required || kind === 'provider';
}

/** The server still refuses to go on without the number. */
export function isPhoneStillRequired(status: OnboardingPhoneStatus | null | undefined): boolean {
    return status?.verified === false && status.required === true;
}

/**
 * What the status answer means. A missing block is an older server, which has
 * nothing to enforce; `verified: false` shows the screen whatever `required`
 * says, so it works before the server's switch is turned on.
 */
export function whatsAppStepFromStatus(
    status: OnboardingPhoneStatus | null | undefined,
    kind: VendorKind,
): WhatsAppStep {
    if (!status || status.verified !== false) return WHATSAPP_STEP_CLEAR;
    return { state: 'show', canPostpone: canPostponeWhatsAppStep(status.required === true, kind) };
}

export function isPhoneUnverifiedError(err: unknown): boolean {
    return err instanceof ApiError && err.code === UNVERIFIED_CODE;
}

/**
 * The full number behind the server's masked one, when this session already
 * holds it — a typo hides behind `+237•••••3456`. Matched rather than assumed:
 * the masked number may be a pending change the session knows nothing about.
 */
export function unmaskPhone(
    masked: string | null,
    known: (string | null | undefined)[],
): string | null {
    if (!masked) return null;
    return (
        known.find(
            (phone) =>
                !!phone &&
                phone.length === masked.length &&
                phone.length > 8 &&
                phone.slice(0, 4) === masked.slice(0, 4) &&
                phone.slice(-4) === masked.slice(-4),
        ) ?? null
    );
}

// ─── "Later" ──────────────────────────────────────────────────────────────────
// Remembered until the tab or the app is closed, per account: a reload does not
// ask again, the next launch does. Storage can be blocked; then it is just asked
// again after a reload.

const LATER_KEY = 'wi-vendor:confirm-whatsapp-later';

export function wasWhatsAppStepPostponed(session: AuthMeVendorResponse | null): boolean {
    try {
        return !!session && sessionStorage.getItem(LATER_KEY) === session.role_entity._id;
    } catch {
        return false;
    }
}

export function rememberWhatsAppStepPostponed(session: AuthMeVendorResponse | null): void {
    try {
        if (session) sessionStorage.setItem(LATER_KEY, session.role_entity._id);
    } catch {
        // storage blocked — asked again after a reload
    }
}

export function forgetWhatsAppStepPostponed(): void {
    try {
        sessionStorage.removeItem(LATER_KEY);
    } catch {
        // storage blocked — nothing was remembered
    }
}
