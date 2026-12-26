/**
 * Locale registry — the single source of truth for which languages the
 * dashboard speaks.
 *
 * Adding a language is a three-line change here plus a catalog under
 * `src/i18n/locales/<code>/`. Nothing else in the app enumerates locales:
 * the Profile language picker, the `<html lang>`/`dir` plumbing and the
 * fallback chain all read from this file.
 *
 * `preferred_language` on the vendor profile is the same field the backend
 * uses to pick a notification language, so the dashboard and the emails /
 * WhatsApp messages a vendor receives always agree.
 */

export const DEFAULT_LOCALE = 'en' as const;

export type Locale = 'en' | 'fr' | 'es' | 'pt' | 'ar';

export interface LocaleMeta {
    code: Locale;
    /** Name in English — used in docs and admin surfaces. */
    label: string;
    /** Name in the language itself — what the picker shows. */
    nativeLabel: string;
    /** Writing direction, applied to `<html dir>`. */
    dir: 'ltr' | 'rtl';
    /**
     * BCP-47 tag handed to `Intl.*`. Kept separate from `code` so a locale can
     * be regionalised (e.g. `pt-BR`) without renaming its catalog directory.
     */
    intlTag: string;
    /**
     * False while a catalog is still a stub that falls back to English.
     * The Profile picker hides these so a vendor cannot select a language
     * that would render as English anyway.
     */
    complete: boolean;
}

export const LOCALES: Record<Locale, LocaleMeta> = {
    en: {
        code: 'en',
        label: 'English',
        nativeLabel: 'English',
        dir: 'ltr',
        intlTag: 'en',
        complete: true,
    },
    fr: {
        code: 'fr',
        label: 'French',
        nativeLabel: 'Français',
        dir: 'ltr',
        intlTag: 'fr',
        complete: true,
    },
    es: {
        code: 'es',
        label: 'Spanish',
        nativeLabel: 'Español',
        dir: 'ltr',
        intlTag: 'es',
        complete: false,
    },
    pt: {
        code: 'pt',
        label: 'Portuguese',
        nativeLabel: 'Português',
        dir: 'ltr',
        intlTag: 'pt',
        complete: false,
    },
    ar: {
        code: 'ar',
        label: 'Arabic',
        nativeLabel: 'العربية',
        dir: 'rtl',
        intlTag: 'ar',
        complete: false,
    },
};

export const SUPPORTED_LOCALES = Object.keys(LOCALES) as Locale[];

/** Locales with a finished catalog — what the Profile picker offers. */
export const SELECTABLE_LOCALES = SUPPORTED_LOCALES.filter((code) => LOCALES[code].complete);

export function isLocale(value: unknown): value is Locale {
    return typeof value === 'string' && value in LOCALES;
}

/**
 * Normalise anything that claims to be a language into a supported locale.
 * Accepts bare codes (`fr`), BCP-47 tags (`fr-CA`, `pt_BR`) and unknown junk,
 * always landing on a locale the app can actually render.
 */
export function resolveLocale(value: unknown): Locale {
    if (isLocale(value)) return value;
    if (typeof value === 'string') {
        const base = value.toLowerCase().replace('_', '-').split('-')[0];
        if (isLocale(base)) return base;
    }
    return DEFAULT_LOCALE;
}

/**
 * The language the vendor actually reads for a given value: an unfinished
 * catalog renders as English (and Arabic would mirror that English), so it
 * counts as English until it is `complete`.
 */
export function displayLocale(value: unknown): Locale {
    const locale = resolveLocale(value);
    return LOCALES[locale].complete ? locale : DEFAULT_LOCALE;
}

/** Best guess from the browser, used before a session is loaded. */
export function detectBrowserLocale(): Locale {
    if (typeof navigator === 'undefined') return DEFAULT_LOCALE;
    for (const lang of navigator.languages ?? [navigator.language]) {
        const resolved = resolveLocale(lang);
        // `resolveLocale` falls back to `en`, so only accept a real match.
        if (lang && resolved !== DEFAULT_LOCALE) return resolved;
        if (lang?.toLowerCase().startsWith('en')) return 'en';
    }
    return DEFAULT_LOCALE;
}

/** localStorage key holding the last locale, so a reload doesn't flash English. */
export const LOCALE_STORAGE_KEY = 'vendor-dash:locale';

/**
 * localStorage key recording a locale the vendor picked **by hand**, as opposed
 * to one inherited from their profile.
 *
 * ── Why a second key ─────────────────────────────────────────────────────────
 *
 * `preferred_language` on the profile is the source of truth, and
 * `SessionLocaleSync` applies it the moment `/auth/me` resolves. That is right
 * for a returning vendor and wrong for the case the sign-in language picker
 * exists to serve: someone who cannot read English switches to French on the
 * *login* screen, signs in or registers, and — because a fresh account's
 * `preferred_language` defaults to `en` — is thrown straight back into English
 * for the whole of onboarding. The picker would appear to do nothing.
 *
 * So a manual pick is remembered as manual, and outranks the profile until the
 * profile catches up. Two things make it permanent, so that it also governs
 * notifications (api-doc/vendor/profile.md), and clear this key: saving a
 * language in `ProfileSettings`, and — for the owner only — the onboarding
 * WhatsApp screen, which saves the pick before it asks for a code
 * (`saveLanguagePick` in `OnboardingProvider`).
 */
export const LOCALE_MANUAL_KEY = 'vendor-dash:locale:manual';

/** Record that this locale was chosen by the vendor, not derived from a profile. */
export function markLocaleManual(locale: Locale): void {
    try {
        localStorage.setItem(LOCALE_MANUAL_KEY, locale);
    } catch {
        // Private mode / storage disabled. The switch still applies for this
        // session; it just will not survive the next session sync.
    }
}

/** The vendor's outstanding manual pick, if there is one. */
export function readManualLocale(): Locale | null {
    try {
        const raw = localStorage.getItem(LOCALE_MANUAL_KEY);
        return isLocale(raw) ? raw : null;
    } catch {
        return null;
    }
}

/** Hand authority back to the profile. */
export function clearManualLocale(): void {
    try {
        localStorage.removeItem(LOCALE_MANUAL_KEY);
    } catch {
        // Nothing to do — see markLocaleManual.
    }
}
