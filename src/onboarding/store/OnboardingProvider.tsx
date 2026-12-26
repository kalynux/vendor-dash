import {
    useEffect,
    useState,
    useCallback,
    useRef,
    type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { OnboardingContext } from '@/onboarding/store/onboarding.context';
import { authService, type LoginPayload, type RegisterPayload } from '@/services/auth.service';
import { onboardingService } from '@/services/onboarding.service';
import { deleteCurrentToken } from '@/lib/fcm';
import { unregisterDevice } from '@/services/devices.service';
import { stopRefreshScheduler } from '@/platform/auth/refreshScheduler';
import { resetPendingOrdersCount } from '@/lib/pending-orders-count';
import { resetAssistantAlerts } from '@/lib/assistant-alerts';
import { resetPendingFeeProposals } from '@/lib/pending-fee-proposals';
import { resetPendingClosureRequest } from '@/lib/pending-closure-request';
import { ACCOUNT_CLOSED_PATH, noticeForCode, type SignedOutState } from '@/lib/signed-out-notice';
import type { AuthLogoutDetail } from '@/services/api';
import { ApiError } from '@/types/api';
import type { WorkspaceOutcome } from '@/types/workspace.types';
import type {
    AuthMeVendorResponse,
    BasicSetupPayload,
    DeliveryLinkingPayload,
    BrandingPayload,
    BrandingFileRef,
    BusinessAddress,
    PolicySetupPayload,
    OnboardingStepResponse,
    VendorOnboardingStep,
    VendorProfileUpdatePayload,
} from '@/types/api';
import type { PhoneVerificationResult } from '@/types/phone-verification.types';
import {
    canPostponeWhatsAppStep,
    forgetWhatsAppStepPostponed,
    initialWhatsAppStep,
    isPhoneStillRequired,
    isPhoneUnverifiedError,
    rememberWhatsAppStepPostponed,
    wasWhatsAppStepPostponed,
    whatsAppStepFromStatus,
    WHATSAPP_STEP_CLEAR,
    type WhatsAppStep,
} from '@/onboarding/whatsapp-step';
import { unsavedLanguagePick } from '@/onboarding/language-pick';
import { clearManualLocale, readManualLocale } from '@/i18n/config';
import { sessionIsStaff } from '@/team/staff-session';
import { vendorKindOf } from '@/lib/vendorKind';
import type {
    Step1FormValues,
    Step2FormValues,
    Step3FormValues,
    Step4FormValues,
} from '@/onboarding/schemas/onboarding.schemas';

// ─── Draft cache ───────────────────────────────────────────────────────────────
// Raw form values for each step, saved synchronously BEFORE the API call.
// This is the reliable source of truth for pre-populating forms on back-navigation,
// since the backend profile response may differ in shape from the form values.

interface StepDrafts {
    basicSetup: Step1FormValues | null;
    deliveryLinking: Step2FormValues | null;
    branding: Step3FormValues | null;
    policySetup: Step4FormValues | null;
}

// ─── State shape ──────────────────────────────────────────────────────────────

export interface OnboardingState {
    /** Full session from auth-me/vendor. Single source of truth for onboarding_step. */
    session: AuthMeVendorResponse | null;

    /** True while the initial auth check is in progress. */
    isInitializing: boolean;

    /** True while a step PUT is in flight. */
    isSubmitting: boolean;

    /** Last API error. Cleared on the next action. */
    error: ApiError | null;

    /**
     * The highest step the backend reports as "next required".
     * 0 = complete, 1–3 = the next step to complete.
     * Used as the canonical max-allowed step for the router guard.
     */
    currentStep: VendorOnboardingStep | null;

    /**
     * The step the user is currently *viewing*.
     * May be a previously completed step when they navigate backwards.
     * Drives the progress bar and the index redirect.
     */
    viewingStep: VendorOnboardingStep | null;

    /**
     * The "Confirm your WhatsApp number" screen, which comes before every step.
     * `OnboardingGuard` shows it; the rules are in `onboarding/whatsapp-step.ts`.
     */
    whatsAppStep: WhatsAppStep;

    /** "Later" — see `canPostponeWhatsAppStep` for who is offered it. */
    postponeWhatsAppStep: () => void;

    /**
     * Open the screen because the server just refused something for want of it.
     * `false` for a team member, who cannot confirm the business's number — the
     * caller shows the refusal instead.
     */
    requireWhatsAppStep: () => boolean;

    /**
     * After an accepted code: read the session and the status again, then close
     * the screen. `false` when the server still wants the number confirmed.
     */
    finishWhatsAppStep: (result: PhoneVerificationResult) => Promise<boolean>;

    /**
     * Put a language picked by hand on the owner's profile, so the server writes
     * to them in it. Awaited before a WhatsApp code is requested. Never rejects:
     * a refused save only means the code arrives in the old language. No-op for
     * a team member and when the profile already agrees.
     */
    saveLanguagePick: () => Promise<void>;

    /**
     * Draft form values per step, saved before each API call.
     * Priority for pre-population: draft → session role_entity → empty defaults.
     */
    drafts: StepDrafts;

    /** Save raw form values for a given step BEFORE the API call. */
    saveDraft(step: 1, values: Step1FormValues): void;
    saveDraft(step: 2, values: Step2FormValues): void;
    saveDraft(step: 3, values: Step3FormValues): void;
    saveDraft(step: 4, values: Step4FormValues): void;

    /** Navigate directly to any step the user has already reached or completed. */
    jumpToStep: (step: VendorOnboardingStep) => void;

    /** Initialize: fetch auth-me/vendor. Call once on app mount via OnboardingGuard. */
    initialize: () => Promise<void>;

    /**
     * Sign in and adopt the resulting session.
     *
     * Exists so the login screen does not have to reach past the provider and
     * then ask it to re-initialize — which would race `initCalled` and, on the
     * bearer transport, spend a second `auth-me` round trip for a session the
     * login response already carried in full. Throws `ApiError` on failure; the
     * screen renders it.
     *
     * Team accounts: the answer may instead be "choose a workspace" (a ticket
     * and a list) or "go to another app" (a handoff). Only a `session` outcome
     * is adopted; the screen routes the other two.
     */
    signIn: (payload: LoginPayload) => Promise<WorkspaceOutcome>;

    /** Redeem a `choose_workspace` ticket for the chosen workspace, adopting a session. */
    chooseWorkspace: (ticket: string, workspaceId: string) => Promise<WorkspaceOutcome>;

    /** Redeem the code another app sent to `/auth/handoff`, adopting a session. */
    redeemHandoff: (code: string) => Promise<WorkspaceOutcome>;

    /**
     * Move the live session to another vendor workspace. On a new session the
     * whole app restarts on it (every list, count and cache belonged to the
     * previous business); a handoff is returned for the caller to open.
     */
    switchWorkspace: (workspaceId: string) => Promise<WorkspaceOutcome>;

    /**
     * Register a vendor account and adopt the resulting session.
     *
     * The response lands on `onboarding_step === 1`, so the caller navigates
     * into the existing onboarding flow rather than anywhere new.
     */
    signUp: (payload: RegisterPayload) => Promise<AuthMeVendorResponse>;

    /** Submit Step 1 — country, timezone, payout_details array. */
    submitBasicSetup: (payload: BasicSetupPayload) => Promise<void>;

    /** Submit Step 2 — select a delivery agency or skip. */
    submitDeliveryLinking: (payload: DeliveryLinkingPayload) => Promise<void>;

    /** Submit Step 3 — branding + addresses, or skip to complete onboarding. */
    submitBranding: (payload: BrandingPayload) => Promise<void>;

    /** Submit Step 4 — policy setup (return, cancellation, support), or skip to complete onboarding. */
    submitPolicySetup: (payload: PolicySetupPayload) => Promise<void>;

    /**
     * Post-onboarding edit (Settings). PATCH /vendor/profile with a partial patch.
     * Merges the submitted fields into session.role_entity and bumps version.
     * Use for payout, addresses, policies, country/timezone. Business
     * name/description/logo/banner are NOT here — they live on the store
     * (`PATCH /api/vendor/store`, see StorefrontSettings).
     *
     * `avatarPreview` is a local-only escape hatch for `avatarFileId`: the PATCH
     * response doesn't echo back a populated file object, so pass the one you already
     * have in hand (or `null` when clearing) and `role_entity.avatar` reflects the new
     * picture immediately. Stripped before the network call.
     */
    updateVendorProfile: (
        patch: Omit<VendorProfileUpdatePayload, 'version'> & {
            avatarPreview?: BrandingFileRef | null;
        },
    ) => Promise<void>;

    /**
     * Post-onboarding: set the default delivery agency (dedicated route). There is
     * no route to clear it once set. Resolves with the backend's message and the
     * count of in-flight order items that were auto-reassigned from the old default.
     */
    setDeliveryAgency: (agencyId: string) => Promise<{ message?: string; reassignedOrderItems: number }>;

    /** Navigate to the previous step (no-op when already on step 1). */
    goBack: () => void;

    /** Logout: clear cookies and redirect to /login. */
    logout: () => Promise<void>;

    /**
     * After the vendor confirmed closing their shop: drop the (already dead)
     * session without calling the server, then go to sign-in — or, when the
     * whole account closed, to the "account closed" screen.
     */
    endClosedShopSession: (accountClosed: boolean) => Promise<void>;

    /** Clear last error. */
    clearError: () => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────
// Declared in its own module (`onboarding.context.ts`) so this file only
// exports components/hooks and Fast Refresh keeps working.

// ─── Step → route mapping ─────────────────────────────────────────────────────

function stepToRoute(step: VendorOnboardingStep | number): string {
    switch (step) {
        case 1: return '/onboarding/basic-setup';
        case 2: return '/onboarding/delivery-linking';
        case 3: return '/onboarding/branding';
        case 4: return '/onboarding/policy-setup';
        case 0: return '/dashboard';
        default: return '/onboarding/unknown';
    }
}

/**
 * The saved business addresses in a profile write's reply, or `undefined` when
 * the reply carries none.
 *
 * ⚠ The onboarding steps and `PATCH /vendor/profile` answer with the camelCase
 * profile DTO (`businessAddresses`), not the snake_case `role_entity` shape the
 * types claim. Reading `business_addresses` off it always came back empty, so a
 * vendor's new addresses never reached the session: the pickup-address pickers
 * and the Addresses tab showed nothing until a reload, and the addresses sat
 * there without the ids the server had just given them.
 */
function profileAddresses(profile: unknown): BusinessAddress[] | undefined {
    if (!profile || typeof profile !== 'object') return undefined;
    const p = profile as { businessAddresses?: unknown; business_addresses?: unknown };
    const list = p.businessAddresses ?? p.business_addresses;
    return Array.isArray(list) ? (list as BusinessAddress[]) : undefined;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function OnboardingProvider({ children }: { children: ReactNode }) {
    const navigate = useNavigate();
    const [session, setSession] = useState<AuthMeVendorResponse | null>(null);
    const [isInitializing, setIsInitializing] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<ApiError | null>(null);
    const [viewingStep, setViewingStep] = useState<VendorOnboardingStep | null>(null);
    const [drafts, setDrafts] = useState<StepDrafts>({
        basicSetup: null,
        deliveryLinking: null,
        branding: null,
        policySetup: null,
    });

    const [whatsAppStep, setWhatsAppStep] = useState<WhatsAppStep>(WHATSAPP_STEP_CLEAR);

    // Prevent double-initialization on React StrictMode double-invoke
    const initCalled = useRef(false);

    const currentStep = session?.role_entity.onboarding_step ?? null;

    const initialize = useCallback(async () => {
        if (initCalled.current) return;
        initCalled.current = true;

        setIsInitializing(true);
        try {
            // Ask the transport whether a session is even possible before
            // spending a round trip on it. On cookie this is always true —
            // httpOnly cookies are invisible to script, so the server is the
            // only one who knows. On bearer we know for free, and skipping the
            // call is the difference between the login screen appearing at once
            // on a cold launch and appearing after a network timeout.
            if (!(await authService.canAttemptSession())) {
                setSession(null);
                return;
            }
            const data = await authService.getAuthMeVendor();
            setSession(data);
            setViewingStep(data.role_entity.onboarding_step);
            setWhatsAppStep(initialWhatsAppStep(data, wasWhatsAppStepPostponed(data)));
        } catch (err) {
            if (err instanceof ApiError && err.isUnauthorized) {
                // Not logged in — guard will redirect to /login
                setSession(null);
            } else {
                setError(
                    err instanceof ApiError
                        ? err
                        : new ApiError(500, 'INIT_FAILED', 'Failed to initialize session'),
                );
            }
        } finally {
            setIsInitializing(false);
        }
    }, []);

    /**
     * Adopt a session that login/register just returned.
     *
     * `initCalled` is set so a later `initialize()` — the guard calls it on
     * mount — does not immediately re-fetch a session we already hold, and is
     * reset by logout so the next sign-in re-initializes cleanly.
     */
    const adoptSession = useCallback((data: AuthMeVendorResponse) => {
        setSession(data);
        setViewingStep(data.role_entity.onboarding_step);
        setWhatsAppStep(initialWhatsAppStep(data, wasWhatsAppStepPostponed(data)));
        setError(null);
        initCalled.current = true;
        // The session is known now. Without this, a page loaded straight onto
        // a screen outside the guard — `/auth/handoff` above all, or `/login`
        // opened directly — never ran `initialize()`, so `isInitializing` kept
        // its starting `true` and the guard showed its skeleton forever.
        setIsInitializing(false);
    }, []);

    /** Adopt the session in an outcome, if it holds one, and pass it on. */
    const adoptOutcome = useCallback(
        (outcome: WorkspaceOutcome) => {
            if (outcome.kind === 'session') adoptSession(outcome.session);
            return outcome;
        },
        [adoptSession],
    );

    const signIn = useCallback(
        async (payload: LoginPayload) => adoptOutcome(await authService.login(payload)),
        [adoptOutcome],
    );

    const chooseWorkspace = useCallback(
        async (ticket: string, workspaceId: string) =>
            adoptOutcome(await authService.chooseWorkspace(ticket, workspaceId)),
        [adoptOutcome],
    );

    const redeemHandoff = useCallback(
        async (code: string) => adoptOutcome(await authService.redeemHandoff(code)),
        [adoptOutcome],
    );

    const switchWorkspace = useCallback(async (workspaceId: string) => {
        const outcome = await authService.switchWorkspace(workspaceId);
        if (outcome.kind === 'session') {
            // A full restart rather than an in-place swap. Orders, products,
            // counts, list caches and the notification feed all belong to the
            // business that was open a moment ago, and they live in a dozen
            // module-level stores; reloading is the one way to be sure none of
            // them leaks into the next business. The new credential is already
            // in place (cookies replaced, or the bearer pair stored).
            window.location.assign('/');
        }
        return outcome;
    }, []);

    const signUp = useCallback(
        async (payload: RegisterPayload) => {
            const data = await authService.register(payload);
            adoptSession(data);
            return data;
        },
        [adoptSession],
    );

    // ── The WhatsApp number, before step 1 ────────────────────────────────────

    const vendorKind = vendorKindOf(session);
    const checkingWhatsApp = whatsAppStep.state === 'checking';
    useEffect(() => {
        if (!checkingWhatsApp) return;
        let cancelled = false;
        onboardingService
            .getOnboardingStatus()
            // Unanswered is not a reason to stop anybody: if the server does
            // insist, the first save it refuses opens the screen.
            .then((res) => whatsAppStepFromStatus(res.data?.phoneVerification, vendorKind), () => WHATSAPP_STEP_CLEAR)
            .then((next) => {
                if (!cancelled) setWhatsAppStep(next);
            });
        return () => {
            cancelled = true;
        };
    }, [checkingWhatsApp, vendorKind]);

    const postponeWhatsAppStep = useCallback(() => {
        rememberWhatsAppStepPostponed(session);
        setWhatsAppStep(WHATSAPP_STEP_CLEAR);
    }, [session]);

    const requireWhatsAppStep = useCallback(() => {
        if (sessionIsStaff(session) === true) return false;
        setWhatsAppStep({
            state: 'show',
            canPostpone: canPostponeWhatsAppStep(true, vendorKindOf(session)),
        });
        return true;
    }, [session]);

    const finishWhatsAppStep = useCallback(async (result: PhoneVerificationResult) => {
        const [status, me] = await Promise.allSettled([
            onboardingService.getOnboardingStatus(),
            authService.getAuthMeVendor(),
        ]);
        if (status.status === 'fulfilled' && isPhoneStillRequired(status.value.data?.phoneVerification)) {
            return false;
        }
        if (me.status === 'fulfilled') {
            // The confirmation may also have activated the account and moved the
            // sign-in number, so the whole session is taken from the server.
            setSession(me.value);
        } else {
            setSession((prev) =>
                prev
                    ? {
                          ...prev,
                          user: { ...prev.user, login_phone: result.phone },
                          role_entity: { ...prev.role_entity, phone: result.phone, phone_verified: true },
                      }
                    : prev,
            );
        }
        setError(null);
        setWhatsAppStep(WHATSAPP_STEP_CLEAR);
        return true;
    }, []);

    const saveLanguagePick = useCallback(async () => {
        const language = unsavedLanguagePick(session, readManualLocale());
        if (!session || !language) return;
        const { _id: vendorId, version = 0 } = session.role_entity;
        try {
            // Not `updateVendorProfile`: that reports a failure as the
            // onboarding error, which the next step would show.
            const res = await onboardingService.updateProfile({ preferred_language: language, version });
            setSession((prev) =>
                prev?.role_entity._id === vendorId
                    ? {
                          ...prev,
                          role_entity: {
                              ...prev.role_entity,
                              preferred_language: language,
                              // The steps send the version too; an old one is refused.
                              version: res.data?.version ?? version + 1,
                          },
                      }
                    : prev,
            );
            // Unless they picked another one while this was on its way.
            if (readManualLocale() === language) clearManualLocale();
        } catch {
            // The pick stays marked: the screen keeps it, and the next code tries again.
        }
    }, [session]);

    const saveDraft = useCallback(
        (step: 1 | 2 | 3 | 4, values: Step1FormValues | Step2FormValues | Step3FormValues | Step4FormValues) => {
            setDrafts((prev) => {
                if (step === 1) return { ...prev, basicSetup: values as Step1FormValues };
                if (step === 2) return { ...prev, deliveryLinking: values as Step2FormValues };
                if (step === 3) return { ...prev, branding: values as Step3FormValues };
                return { ...prev, policySetup: values as Step4FormValues };
            });
        },
        [],
    );

    const handleStepResponse = useCallback(
        (response: OnboardingStepResponse, submittedFromStep: number) => {
            const { completionStatus, profile } = response.data;
            const backendStep = completionStatus.onboardingStep;
            const savedAddresses = profileAddresses(profile);

            setSession((prev) => {
                if (!prev) return prev;
                return {
                    ...prev,
                    role_entity: {
                        ...prev.role_entity,
                        ...profile,
                        onboarding_step: backendStep,
                        // Carry forward the incremented version for the next OCC write
                        version: profile.version ?? prev.role_entity.version,
                        // Each step's API response only returns fields relevant to that step.
                        // Preserve data set by earlier steps so back-navigation can still
                        // repopulate those forms when no in-memory draft exists.
                        payout_details: profile.payout_details ?? prev.role_entity.payout_details,
                        default_delivery_agency_id: profile.default_delivery_agency_id ?? prev.role_entity.default_delivery_agency_id,
                        branding: profile.branding ?? prev.role_entity.branding,
                        // Every step returns the saved list, so an empty one means
                        // the vendor has none — not "unchanged". Carrying the old
                        // list forward is only right when the reply has no list.
                        business_addresses: savedAddresses ?? prev.role_entity.business_addresses,
                    },
                };
            });

            // The step-3 draft existed to repopulate the form on back-navigation.
            // Once the save lands, the session holds the same addresses *with*
            // the ids the server just minted — the draft has none, so reusing it
            // would resubmit every address as new.
            if (submittedFromStep === 3) {
                setDrafts((prev) => ({ ...prev, branding: null }));
            }

            // Always navigate to the *next sequential step* after the one just submitted.
            // Never jump to the backend's max step — that would skip intermediate steps
            // when the user goes back and resubmits an earlier step.
            // Exception: if backend says 0 (complete) → go to dashboard immediately.
            if (backendStep === 0) {
                setViewingStep(0 as VendorOnboardingStep);
                navigate('/dashboard', { replace: true });
            } else {
                const nextViewStep = (submittedFromStep + 1) as VendorOnboardingStep;
                setViewingStep(nextViewStep);
                navigate(stepToRoute(nextViewStep), { replace: true });
            }
        },
        [navigate],
    );

    const wrapStep = useCallback(
        async (fn: () => Promise<OnboardingStepResponse>, submittedFromStep: number) => {
            setIsSubmitting(true);
            setError(null);
            try {
                const response = await fn();
                handleStepResponse(response, submittedFromStep);
            } catch (err) {
                const apiErr =
                    err instanceof ApiError
                        ? err
                        : new ApiError(500, 'SUBMIT_FAILED', 'Step submission failed');
                // The form's draft is already saved, so it is filled in again
                // when the vendor comes back from confirming the number.
                if (isPhoneUnverifiedError(apiErr)) requireWhatsAppStep();
                setError(apiErr);
                throw apiErr;
            } finally {
                setIsSubmitting(false);
            }
        },
        [handleStepResponse, requireWhatsAppStep],
    );

    const submitBasicSetup = useCallback(
        (payload: BasicSetupPayload) =>
            wrapStep(() => onboardingService.submitBasicSetup(payload), 1),
        [wrapStep],
    );

    const submitDeliveryLinking = useCallback(
        (payload: DeliveryLinkingPayload) =>
            wrapStep(() => onboardingService.submitDeliveryLinking(payload), 2),
        [wrapStep],
    );

    const submitBranding = useCallback(
        (payload: BrandingPayload) =>
            wrapStep(() => onboardingService.submitBranding(payload), 3),
        [wrapStep],
    );

    const submitPolicySetup = useCallback(
        (payload: PolicySetupPayload) =>
            wrapStep(() => onboardingService.submitPolicySetup(payload), 4),
        [wrapStep],
    );

    const updateVendorProfile = useCallback(
        async (
            patch: Omit<VendorProfileUpdatePayload, 'version'> & {
                avatarPreview?: BrandingFileRef | null;
            },
        ) => {
            setIsSubmitting(true);
            setError(null);
            const { avatarPreview, ...writePatch } = patch;
            try {
                const currentVersion = session?.role_entity.version ?? 0;
                const res = await onboardingService.updateProfile({
                    ...writePatch,
                    version: currentVersion,
                });
                const nextVersion = res.data?.version ?? currentVersion + 1;
                // Since 2026-10-18 the save itself can activate the account (verified
                // phone + a display name), and the response's `status` already says
                // so. Taken from the response, unlike the fields below — it is not
                // something we sent.
                const nextStatus = typeof res.data?.status === 'string' ? res.data.status : undefined;
                // Addresses are the exception to "apply what we sent": a new
                // one only gets its id from the server, and the product pickup
                // pickers skip any address without one.
                const savedAddresses =
                    writePatch.business_addresses !== undefined ? profileAddresses(res.data) : undefined;

                // Optimistically merge the submitted fields into role_entity. The PATCH
                // response DTO is camelCase and not shaped like VendorRoleEntity, so we
                // apply what we sent rather than trusting the response body wholesale.
                setSession((prev) => {
                    if (!prev) return prev;
                    const re = prev.role_entity;
                    return {
                        ...prev,
                        role_entity: {
                            ...re,
                            ...(writePatch.country !== undefined ? { country: writePatch.country } : {}),
                            ...(writePatch.timezone !== undefined ? { timezone: writePatch.timezone } : {}),
                            ...(writePatch.preferred_language !== undefined ? { preferred_language: writePatch.preferred_language } : {}),
                            ...(writePatch.payout_details !== undefined ? { payout_details: writePatch.payout_details } : {}),
                            ...(writePatch.business_addresses !== undefined
                                ? { business_addresses: savedAddresses ?? writePatch.business_addresses }
                                : {}),
                            // `avatarFileId` is a write-shape id; mirror the populated
                            // preview (or `null` on clear) into the read-shape `avatar`.
                            ...(avatarPreview !== undefined ? { avatar: avatarPreview } : {}),
                            ...(writePatch.social_links !== undefined ? { social_links: { ...re.social_links, ...writePatch.social_links } } : {}),
                            ...(writePatch.policies !== undefined ? { policies: writePatch.policies } : {}),
                            ...(writePatch.displayName !== undefined ? { display_name: writePatch.displayName } : {}),
                            ...(writePatch.phone !== undefined ? { phone: writePatch.phone } : {}),
                            ...(nextStatus !== undefined ? { status: nextStatus } : {}),
                            version: nextVersion,
                        },
                    };
                });
            } catch (err) {
                const apiErr =
                    err instanceof ApiError
                        ? err
                        : new ApiError(500, 'UPDATE_FAILED', 'Profile update failed');
                setError(apiErr);
                throw apiErr;
            } finally {
                setIsSubmitting(false);
            }
        },
        [session?.role_entity.version],
    );

    const setDeliveryAgency = useCallback(async (agencyId: string) => {
        setIsSubmitting(true);
        setError(null);
        try {
            const res = await onboardingService.setDefaultDeliveryAgency(agencyId);
            setSession((prev) =>
                prev
                    ? { ...prev, role_entity: { ...prev.role_entity, default_delivery_agency_id: agencyId } }
                    : prev,
            );
            return { message: res.message, reassignedOrderItems: res.meta?.reassignedOrderItems ?? 0 };
        } catch (err) {
            const apiErr =
                err instanceof ApiError
                    ? err
                    : new ApiError(500, 'UPDATE_FAILED', 'Could not set delivery agency');
            setError(apiErr);
            throw apiErr;
        } finally {
            setIsSubmitting(false);
        }
    }, []);

    const goBack = useCallback(() => {
        const v = viewingStep;
        if (!v || v <= 1) return;
        const prevStep = (v - 1) as VendorOnboardingStep;
        setViewingStep(prevStep);
        navigate(stepToRoute(prevStep), { replace: true });
    }, [viewingStep, navigate]);

    const jumpToStep = useCallback(
        (step: VendorOnboardingStep) => {
            if (!currentStep || step === 0 || step > currentStep) return;
            setViewingStep(step);
            navigate(stepToRoute(step), { replace: true });
        },
        [currentStep, navigate],
    );

    const logout = useCallback(async () => {
        // ⚠ The order here is load-bearing and must be preserved
        // (CAPACITOR-PLAN.md → P4.1). `DELETE /vendor/devices` authenticates with
        // the very credential `authService.logout()` destroys, so the token has
        // to be collected and sent BEFORE the session ends — not after, and not
        // in parallel. Best-effort either way: the backend self-heals stale
        // tokens, so failures here are non-fatal.
        try {
            const token = await deleteCurrentToken();
            if (token) await unregisterDevice(token);
        } catch {
            // ignore — proceed with logout regardless
        }
        // Between the two, deliberately. `authService.logout()` stops the
        // scheduler as well (P2.5) — but only after the device-unregister round
        // trip above has finished, and that is exactly the window in which a
        // proactive refresh for a session the vendor has already left would
        // fire. Idempotent, so the second call costs nothing.
        stopRefreshScheduler();
        try {
            await authService.logout();
        } catch {
            // best-effort; redirect regardless
        } finally {
            setSession(null);
            setWhatsAppStep(WHATSAPP_STEP_CLEAR);
            forgetWhatsAppStepPostponed();
            resetPendingOrdersCount();
            resetAssistantAlerts();
            resetPendingFeeProposals();
            resetPendingClosureRequest();
            setDrafts({ basicSetup: null, deliveryLinking: null, branding: null, policySetup: null });
            initCalled.current = false;
            navigate('/login', { replace: true });
        }
    }, [navigate]);

    /**
     * The sign-out after a confirmed shop closure (ADR-A10).
     *
     * Not `logout()`: the confirm answer already cleared the cookies and the
     * server refuses this session from now on, so `DELETE /vendor/devices` would
     * come back `AUTH_ROLE_CLOSED`, and the API client would answer THAT with its
     * own `auth:logout` → `/login` — the wrong place when the whole account
     * closed. Only local teardown here; the backend stops pushing to a closed
     * role on its own.
     */
    const endClosedShopSession = useCallback(async (accountClosed: boolean) => {
        try {
            await deleteCurrentToken();
        } catch {
            // best-effort
        }
        stopRefreshScheduler();
        try {
            // Cookie: a no-op POST to an already-cleared session. Bearer: forgets the pair.
            await authService.logout();
        } catch {
            // best-effort
        }
        setSession(null);
        setWhatsAppStep(WHATSAPP_STEP_CLEAR);
        resetPendingOrdersCount();
        resetAssistantAlerts();
        resetPendingFeeProposals();
        resetPendingClosureRequest();
        setDrafts({ basicSetup: null, deliveryLinking: null, branding: null, policySetup: null });
        initCalled.current = false;
        if (accountClosed) {
            navigate(ACCOUNT_CLOSED_PATH, { replace: true });
        } else {
            const state: SignedOutState = { notice: 'shopClosed' };
            navigate('/login', { replace: true, state });
        }
    }, [navigate]);

    /**
     * The API client dispatches `auth:logout` when a session ends underneath us
     * — a dead refresh cookie, or a password change elsewhere that revoked every
     * token this account holds (`401 AUTH_PASSWORD_CHANGED`, terminal by
     * contract). Cookies are already cleared by then; what is left is the local
     * state, and the contract is to drop it and send the user to sign-in.
     *
     * This lives on the provider rather than a route guard so it fires on every
     * screen. Mounted only on a dashboard route, a guard-local listener left the
     * user staring at a stale page with a dead session behind it.
     */
    useEffect(() => {
        const handler = (event: Event) => {
            setSession(null);
            setWhatsAppStep(WHATSAPP_STEP_CLEAR);
            forgetWhatsAppStepPostponed();
            resetPendingOrdersCount();
            resetAssistantAlerts();
            resetPendingFeeProposals();
            resetPendingClosureRequest();
            setDrafts({ basicSetup: null, deliveryLinking: null, branding: null, policySetup: null });
            initCalled.current = false;
            // A request still in flight when the shop closed lands here too.
            // The "account closed" screen is the final stop — never bounce off it.
            if (window.location.pathname === ACCOUNT_CLOSED_PATH) return;
            const detail = (event as CustomEvent<AuthLogoutDetail | undefined>).detail;
            // Say why on the sign-in screen rather than looking like a timeout:
            // a closed or suspended shop, a business whose owner is suspended
            // (O-26), a seat the owner paused or ended. See `noticeForCode`.
            const notice = noticeForCode(detail?.code, detail?.hint);
            // A request that was already on the wire when the session ended
            // comes back as a plain `AUTH_MISSING_TOKEN` a moment later. Already
            // on sign-in, it must not replace the reason shown with nothing.
            if (!notice && window.location.pathname === '/login') return;
            const state: SignedOutState | undefined = notice ? { notice } : undefined;
            navigate('/login', { replace: true, state });
        };
        window.addEventListener('auth:logout', handler);
        return () => window.removeEventListener('auth:logout', handler);
    }, [navigate]);

    const clearError = useCallback(() => setError(null), []);

    return (
        <OnboardingContext.Provider
            value={{
                session,
                isInitializing,
                isSubmitting,
                error,
                currentStep,
                viewingStep,
                whatsAppStep,
                postponeWhatsAppStep,
                requireWhatsAppStep,
                finishWhatsAppStep,
                saveLanguagePick,
                drafts,
                saveDraft,
                jumpToStep,
                initialize,
                signIn,
                chooseWorkspace,
                redeemHandoff,
                switchWorkspace,
                signUp,
                submitBasicSetup,
                submitDeliveryLinking,
                submitBranding,
                submitPolicySetup,
                updateVendorProfile,
                setDeliveryAgency,
                goBack,
                logout,
                endClosedShopSession,
                clearError,
            }}
        >
            {children}
        </OnboardingContext.Provider>
    );
}
