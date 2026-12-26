import { useEffect, useRef } from 'react';

import { useOnboarding } from '@/onboarding/store/onboarding.store';
import { teamMeService } from '@/services/team-me.service';
import { useSeatLanguage } from '@/team/seat-language';
import { useTeamContext } from '@/team/team-context';
import { useI18n } from './I18nContext';
import { clearManualLocale, displayLocale, readManualLocale, resolveLocale } from './config';

/**
 * Binds the dashboard language to the vendor's Profile setting.
 *
 * `preferred_language` on the vendor profile is the source of truth. It arrives
 * with the session, so the provider boots from `localStorage` (no flash of the
 * wrong language on reload) and this component reconciles once `/auth/me`
 * resolves — and again the moment the Profile tab saves a new value, which is
 * what makes the switch take effect instantly without a refresh.
 *
 * ── A team member ────────────────────────────────────────────────────────────
 *
 * Their session's profile is the OWNER's, so its language is the owner's. Their
 * own choice is on their seat (`@/team/seat-language`): it wins when set, and
 * "same as the shop" (`null`) falls back to the profile as above. Nothing is
 * applied until the seat has answered, so the owner's language never flashes
 * in between; if the seat cannot be read, the shop's language is used and the
 * request is not repeated.
 *
 * ── The one thing that outranks the profile ──────────────────────────────────
 *
 * A locale the vendor picked by hand from `LanguageSwitcher`, until the profile
 * catches up with it. Without that exception the sign-in language picker is a
 * no-op for the vendor it exists for: a new account's `preferred_language`
 * defaults to `en`, so choosing Français on the login screen would survive
 * exactly as long as it took `/auth/me` to answer, and the whole of onboarding
 * would still be in English. See `LOCALE_MANUAL_KEY`.
 *
 * The exception retires itself the moment the two agree — which is what saving a
 * language in Account → Localization does, and is also why that screen clears
 * the marker outright when the vendor picks something different there.
 *
 * Renders nothing; mount it inside `OnboardingProvider` and `TeamContextProvider`.
 */
export function SessionLocaleSync() {
    const { session } = useOnboarding();
    const { setLocale } = useI18n();
    const team = useTeamContext();
    const seat = useSeatLanguage();
    const setSeat = seat.set;

    const isStaff = !team.isOwner;
    const workspaceId = team.context?.workspaceId ?? null;
    const seatLoaded = isStaff && workspaceId !== null && seat.workspaceId === workspaceId;

    // One read of the person's seats per workspace, for this seat's language.
    useEffect(() => {
        if (!isStaff || !workspaceId || seat.workspaceId === workspaceId) return;
        let cancelled = false;
        teamMeService.memberships().then(
            (rows) => {
                if (cancelled) return;
                const row = rows.find((r) => r.workspaceId === workspaceId);
                setSeat(workspaceId, row?.personal?.language ?? null);
            },
            () => !cancelled && setSeat(workspaceId, null),
        );
        return () => {
            cancelled = true;
        };
    }, [isStaff, workspaceId, seat.workspaceId, setSeat]);

    const profileLanguage = session?.role_entity?.preferred_language ?? null;
    // A team member waits for their seat — unless the team context itself never
    // came, in which case the shop's language is all there is.
    const waiting = isStaff && !seatLoaded && !(team.ready && !workspaceId);
    const sessionLanguage = waiting
        ? null
        : (seatLoaded ? seat.language : null) || profileLanguage;
    // Only react to *changes* in the effective value. Without this, the sync
    // would fight any other caller of `setLocale` on every render.
    const lastApplied = useRef<string | null>(null);

    useEffect(() => {
        if (!sessionLanguage) return;

        const profileLocale = resolveLocale(sessionLanguage);
        const manual = readManualLocale();
        if (manual) {
            // The profile has caught up — the pick is no longer an override, so
            // stop treating it as one and let the profile govern from here.
            if (manual === profileLocale) clearManualLocale();
            // Either way there is nothing to apply: the manual locale is either
            // already active, or it is deliberately winning over the profile.
            else return;
        }

        if (lastApplied.current === sessionLanguage) return;
        lastApplied.current = sessionLanguage;
        // An account can be in a language this app has not finished (the main
        // site signs people up in all five): messages use it, the screen cannot.
        setLocale(displayLocale(profileLocale));
    }, [sessionLanguage, setLocale]);

    return null;
}
