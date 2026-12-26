// ─── Auth service ─────────────────────────────────────────────────────────────
//
// Every call here goes through `authStrategy.paths`, so the same function talks
// to `/auth/login` in a browser and `/auth/mobile/login` on a device without the
// caller knowing which. Responses are byte-identical apart from the `tokens`
// key, which only the mobile namespace returns and only the bearer transport
// stores — `captureTokens` is a no-op on cookie, so there is no branch here.
//
// Password reset is deliberately NOT in the switched set: `/auth/forgot-password`
// and `/auth/reset-password` live in the base namespace and neither mints a
// session, so both transports use them unchanged.
//
// The three `captureTokens` sites below are also where the proactive refresh
// scheduler (P2.5) is started, because they are exactly the moments a new expiry
// deadline comes into existence outside a refresh — and a refresh re-arms the
// timer itself. `startRefreshScheduler()` arms nothing when the token store is
// empty, which is always true on the cookie transport, so the web build is
// unaffected by these calls.

import { api, unwrapEnvelope } from './api';
import { fetchContactState } from './contact-change.service';
import { onboardingService } from './onboarding.service';
import { authStrategy } from '@/platform/auth/strategy';
import { startRefreshScheduler, stopRefreshScheduler } from '@/platform/auth/refreshScheduler';
import type { Locale } from '@/i18n/config';
import { ApiError, type AuthMeVendorResponse, type AuthTokens, type ChangePasswordPayload } from '@/types/api';
import type {
    TeamContext,
    Workspace,
    WorkspaceHandoff,
    WorkspaceList,
    WorkspaceOutcome,
} from '@/types/workspace.types';
import type { VendorKind } from '@/lib/vendorKind';

/** Shape shared by login, register and add-role. */
interface AuthSessionResponse extends AuthMeVendorResponse {
    tokens?: AuthTokens;
    /** On the workspace routes: the workspace the session was opened in. */
    workspaceId?: string;
}

/**
 * Every answer a session-making route can give, before it is told apart.
 *
 * A signed-in answer has no `step`. `choose_workspace` and `handoff` set no
 * cookie and carry no tokens. `switch-workspace` without `app` answers a bare
 * `{ handoff }` with no `step` — this app always sends `app`, but the handoff
 * is recognised by its key either way.
 */
type RawWorkspaceAnswer = Partial<AuthSessionResponse> & {
    step?: string;
    ticket?: string;
    ticketExpiresIn?: number;
    workspaces?: Workspace[];
    handoff?: WorkspaceHandoff;
};

/**
 * Which app this is, on every call that lists or enters workspaces (O-4): the
 * server then lists only vendor workspaces and hands off the rest.
 */
const APP = 'vendor' as const;

export interface LoginPayload {
    /** Phone (E.164) or email — the backend accepts either. */
    identifier: string;
    password: string;
    /**
     * Sign straight into this workspace, skipping the picker. Only ever an id
     * the server gave — the phone app uses it to sign back into the SAME
     * workspace after its own password change.
     */
    workspaceId?: string;
}

/**
 * Turn a raw answer into an outcome, storing the session when there is one.
 *
 * The capture and the scheduler start happen here and only for a session:
 * the two other answers carry no credential, so there is nothing to store.
 */
async function adoptAnswer(raw: unknown): Promise<WorkspaceOutcome> {
    const res = unwrapEnvelope<RawWorkspaceAnswer>(raw);
    if (res.handoff) {
        return { kind: 'handoff', handoff: res.handoff };
    }
    if (res.step === 'choose_workspace' && res.ticket) {
        return {
            kind: 'choose',
            ticket: res.ticket,
            expiresAt: Date.now() + (res.ticketExpiresIn ?? 300) * 1000,
            workspaces: Array.isArray(res.workspaces) ? res.workspaces : [],
        };
    }
    await authStrategy.captureTokens(res.tokens);
    startRefreshScheduler();
    return { kind: 'session', session: res as AuthMeVendorResponse };
}

/**
 * Whether this device is still signed in after its own password change.
 *
 * `'sign-in-again'` means the password DID change but this device could not get
 * a fresh session — the caller must end the session deliberately, with a message,
 * rather than let the vendor discover it as a surprise sign-out on their next tap.
 */
export type PasswordChangeOutcome = 'signed-in' | 'sign-in-again';

export interface RegisterPayload {
    phone: string;
    password: string;
    name: string;
    email?: string;
    business_name: string;
    /**
     * The vendor ticked "I agree to the Terms of Service and Privacy Policy".
     * The backend refuses a vendor registration without it (400
     * VALIDATION_ERROR on `terms_accepted`), and the form cannot submit
     * unticked, so it is only ever `true`.
     */
    terms_accepted: true;
    /**
     * Optional, and never refuses a registration: a bad code is ignored and the
     * response says nothing about it, so nothing is shown either way. Register
     * only — only a brand-new account can be referred, so add-role never takes it.
     */
    referral_code?: string;
    /**
     * `'seller'` sells products, `'provider'` advertises a service business
     * (service listings). Absent = seller. Set once at sign-up and never
     * changeable by the vendor — nothing in this app writes it afterwards.
     */
    vendorKind?: VendorKind;
    /**
     * The language on screen at sign-up, picked or detected. The new account
     * starts in it, so the first WhatsApp code is already readable. A server
     * that does not know the field ignores it.
     */
    preferred_language: Locale;
}

export const authService = {
    /**
     * Sign in to the vendor app.
     *
     * Sends `app: "vendor"`, no longer `role` (team accounts, O-4): the server
     * lists only this app's workspaces. One → signed in, exactly as before.
     * Several → `choose_workspace` with a ticket. A chosen workspace of another
     * app → `handoff`. Login no longer answers `400 AUTH_ROLE_REQUIRED`.
     *
     * A public call: a wrong password is `401 AUTH_INVALID_CREDENTIALS` and is
     * thrown as that, never mistaken for an expired session.
     */
    async login(payload: LoginPayload): Promise<WorkspaceOutcome> {
        const body: Record<string, string> = {
            identifier: payload.identifier,
            password: payload.password,
            app: APP,
        };
        if (payload.workspaceId) body.workspaceId = payload.workspaceId;
        try {
            return adoptAnswer(await api.postPublic(authStrategy.paths.login, body));
        } catch (err) {
            // A server from before team accounts ignores `app` and still wants
            // a role from an account that holds several. The new one never
            // answers this, so the retry only ever runs against the old one —
            // it keeps the phone app signing in whichever ships first.
            if (err instanceof ApiError && err.code === 'AUTH_ROLE_REQUIRED') {
                return adoptAnswer(
                    await api.postPublic(authStrategy.paths.login, { ...body, role: 'vendor' }),
                );
            }
            throw err;
        }
    },

    /**
     * Sign in only to accept a team invitation (api-doc/auth/workspaces.md §
     * Invitations): `accept` takes a session of ANY role, so this sends no
     * `app` — with `app: "vendor"` a person whose only account is a shopper one
     * would be refused (`customer_only`) before they could join. Several
     * workspaces → the first one that is open is entered; the session is only
     * a key for `accept`, which is followed by a switch into the new seat.
     *
     * Throws `403 AUTH_WORKSPACE_UNAVAILABLE` (`no_workspace`) when there is
     * nothing to sign in to.
     */
    async signInToAccept(identifier: string, password: string): Promise<void> {
        const first = await adoptAnswer(
            await api.postPublic(authStrategy.paths.login, { identifier, password }),
        );
        if (first.kind === 'session') return;
        if (first.kind === 'choose') {
            const pick = first.workspaces.find((w) => w.available);
            if (pick) {
                const entered = await adoptAnswer(
                    await api.postPublic(authStrategy.paths.workspace, { ticket: first.ticket, workspaceId: pick.id }),
                );
                if (entered.kind === 'session') return;
            }
        }
        throw new ApiError(403, 'AUTH_WORKSPACE_UNAVAILABLE', 'No workspace to accept the invitation from', {
            detailsObject: { hint: 'no_workspace' },
        });
    },

    /**
     * Redeem a `choose_workspace` ticket. 5 minutes, single use, and spent by
     * the attempt whatever it answers — on any refusal, sign in again.
     */
    async chooseWorkspace(ticket: string, workspaceId: string): Promise<WorkspaceOutcome> {
        return adoptAnswer(await api.postPublic(authStrategy.paths.workspace, { ticket, workspaceId }));
    },

    /**
     * Move the live session to another workspace. A vendor workspace answers a
     * new session (this browser's cookies are replaced — one workspace per
     * browser); anything else a handoff, leaving the current session as it is.
     * Never resets the 90-day sign-in cap.
     */
    async switchWorkspace(workspaceId: string): Promise<WorkspaceOutcome> {
        return adoptAnswer(await api.post(authStrategy.paths.switchWorkspace, { workspaceId, app: APP }));
    },

    /**
     * Turn the 60-second, single-use code another app sent to `/auth/handoff`
     * into a session here. Unknown, used or expired → `401 AUTH_HANDOFF_CODE_INVALID`.
     */
    async redeemHandoff(code: string): Promise<WorkspaceOutcome> {
        return adoptAnswer(await api.postPublic(authStrategy.paths.handoffRedeem, { code }));
    },

    /** The vendor workspaces this person can open, for the header switcher. */
    async listWorkspaces(): Promise<WorkspaceList> {
        const res = unwrapEnvelope<Partial<WorkspaceList>>(await api.get(`/me/workspaces?app=${APP}`));
        return {
            current: res.current ?? null,
            workspaces: Array.isArray(res.workspaces) ? res.workspaces : [],
        };
    },

    /** What this session may do inside its business (`GET /me/team-context`). */
    async getTeamContext(): Promise<TeamContext> {
        return unwrapEnvelope<TeamContext>(await api.get('/me/team-context'));
    },

    /**
     * Create a vendor account. Lands on `onboarding_step === 1`, which routes
     * straight into the existing onboarding flow — there is no separate
     * post-registration screen to build.
     */
    async register(payload: RegisterPayload): Promise<AuthMeVendorResponse> {
        const res = unwrapEnvelope<AuthSessionResponse>(
            await api.post(authStrategy.paths.register, { ...payload, role: 'vendor' }),
        );
        await authStrategy.captureTokens(res.tokens);
        startRefreshScheduler();
        return res;
    },

    /**
     * Restores session and returns full user + role_entity.
     * Use `role_entity.onboarding_step` for routing decisions.
     *
     * On cookie the backend re-issues fresh cookies; on bearer it returns a fresh
     * pair in `tokens`, which is why the capture below is not optional — skipping
     * it would leave a launched app running on whatever was in storage.
     *
     * Auth responses were moved onto the standard `{ success, data }` envelope in
     * the 2026-07-17 breaking change (see api-doc/auth/README.md), so we unwrap
     * `data`. `unwrapEnvelope` also tolerates the legacy bare payload.
     */
    async getAuthMeVendor(): Promise<AuthMeVendorResponse> {
        const res = unwrapEnvelope<AuthSessionResponse>(
            await api.get(authStrategy.paths.authMe('vendor')),
        );
        await authStrategy.captureTokens(res.tokens);
        startRefreshScheduler();
        return res;
    },

    /**
     * Whether it is worth calling {@link getAuthMeVendor} on launch.
     *
     * Cookie mode cannot read its own httpOnly cookies, so it always says yes.
     * Bearer mode knows whether it holds a pair and skips a doomed round trip —
     * which on a cold native launch is the difference between the login screen
     * appearing at once and appearing after a network timeout.
     */
    canAttemptSession(): Promise<boolean> {
        return authStrategy.canAttemptSession();
    },

    /**
     * End the session.
     *
     * Cookie mode asks the server (only it can clear an httpOnly cookie); bearer
     * mode discards the stored pair, which IS the logout — the mobile namespace
     * sets no cookie and has no logout route. Never throws.
     */
    logout(): Promise<void> {
        // Before the credential goes, not after: a timer left armed on a
        // signed-out app keeps calling refresh until the process ends. The
        // `auth:logout` listener inside the scheduler covers the session-ended-
        // underneath-us path; this covers the deliberate sign-out, which does not
        // dispatch that event.
        stopRefreshScheduler();
        return authStrategy.endSession();
    },

    /**
     * Change the account password, and keep THIS device signed in.
     *
     * The change revokes every token minted before it, this device's included.
     * In a browser that costs nothing — the replacement pair arrives as cookies
     * on the same response. The phone app gets no replacement it can use (see
     * `passwordChangeKeepsSession`), so there this signs straight back in with the
     * new password, as api-doc/me/password.md asks. Without it the screen said
     * "this one stays signed in" and the very next tap signed the vendor out.
     *
     * Throws only when the password was NOT changed, so the caller's error path
     * stays "nothing happened". Everything after the change reports through the
     * outcome instead — see {@link PasswordChangeOutcome}.
     */
    async changePassword(payload: ChangePasswordPayload): Promise<PasswordChangeOutcome> {
        const keepsSession = authStrategy.passwordChangeKeepsSession;

        // Who to sign back in as — read BEFORE the change, while the token still
        // works; afterwards nothing authenticated does. The session's own
        // `login_phone` is not good enough: a phone change confirmed on the
        // Security tab is never written back to it, and it would name a number
        // that no longer signs in.
        const contact = keepsSession ? null : await fetchContactState();
        // The workspace to come back to. A person with several would otherwise
        // be answered `choose_workspace` and land nowhere; the change itself
        // keeps them where they were, so the re-sign-in should too. Best-effort:
        // an older server without the route just signs in the old way.
        const workspaceId = keepsSession
            ? undefined
            : await authService.getTeamContext().then((c) => c.workspaceId, () => undefined);

        await onboardingService.changePassword(payload);
        if (keepsSession) return 'signed-in';

        const identifier = contact?.phone ?? contact?.email;
        if (!identifier) return 'sign-in-again';
        try {
            // Straight away, before anything else can go out on the dead token.
            // `login` stores the new pair and re-arms the refresh timer.
            const outcome = await authService.login({ identifier, password: payload.newPassword, workspaceId });
            return outcome.kind === 'session' ? 'signed-in' : 'sign-in-again';
        } catch {
            return 'sign-in-again';
        }
    },

    /** Start a password reset. Base namespace — identical on both transports. */
    async forgotPassword(identifier: string): Promise<void> {
        await api.post('/auth/forgot-password', { identifier });
    },

    /** Complete a password reset with the emailed token. Signs nobody in. */
    async resetPassword(token: string, password: string): Promise<void> {
        await api.post('/auth/reset-password', { token, password });
    },
};
