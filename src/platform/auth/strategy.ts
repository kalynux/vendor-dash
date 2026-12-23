/**
 * The auth transport: one interface, two implementations, one selection.
 *
 * The backend did not add a marker header — **the route namespace is the
 * switch** (backend api-doc/auth/FRONTEND-CHANGELOG-mobile-auth.md §1.2). A
 * browser client posts to `/auth/login` and rides httpOnly cookies; a native
 * client posts to `/auth/mobile/login` and rides an `Authorization` header.
 * Request bodies and the non-`tokens` half of every response are byte-identical,
 * so the difference really is only these four questions:
 *
 *   what headers · what credentials mode · how to refresh · which paths
 *
 * ── Why this exists at all ────────────────────────────────────────────────────
 *
 * The backend sets `sameSite: 'lax'` on both auth cookies. Today
 * `vendor.wi-mall.com` and `api.wi-mall.com` are the same site, so Lax works.
 * From a Capacitor WebView the origin is `https://vendor.wi-mall.internal` (or
 * `capacitor://…` on iOS), which is a *different site* — a Lax cookie is never
 * sent, and no CORS setting changes that. It is the same JWT with the same
 * lifetime and the same revocation rule; only delivery differs.
 *
 * Everything above this file — `api.ts`, the services, the stores, the screens —
 * asks the strategy and never asks the platform. That is the rule that keeps
 * `if (isNative)` out of the request path.
 *
 * See CAPACITOR-PLAN.md (agency-dash) → P1.2.
 */
import { ApiError, type AuthTokens } from '@/types/api';
import { BASE_URL, buildApiError } from '@/services/http';
import { useBearerAuth } from '../env';
import { isUsableWireTokens, tokenStore } from './tokenStore';

/**
 * The endpoint paths that differ between transports. Everything else —
 * `/auth/forgot-password`, `/auth/reset-password`, `/me/password`, and the whole
 * vendor API — lives in the base namespace and works unchanged from both.
 */
export interface AuthPaths {
  login: string;
  register: string;
  addRole: string;
  authMe: (role: string) => string;
  /**
   * Team accounts (api-doc/auth/workspaces.md). The three routes come in the
   * same two namespaces as `login`: the base one sets cookies, the mobile twin
   * returns `data.tokens` and sets none.
   *
   * `workspace` redeems a `choose_workspace` ticket, `switchWorkspace` moves a
   * live session to another workspace, `handoffRedeem` turns the 60-second code
   * another app sent here into a session.
   */
  workspace: string;
  switchWorkspace: string;
  handoffRedeem: string;
}

export interface AuthStrategy {
  /** Which transport is active. For diagnostics and tests — never branch on it in app code. */
  readonly mode: 'cookie' | 'bearer';

  /** Headers to merge into every request. Empty on cookie, `Authorization` on bearer. */
  authHeaders(): Promise<Record<string, string>>;

  /** Whether `fetch` should send cookies. */
  readonly credentials: RequestCredentials;

  /** Perform a refresh. Throws `ApiError` on failure. */
  refresh(): Promise<void>;

  /**
   * Hand over a `tokens` envelope from any response that carried one (login,
   * register, add-role, auth-me, refresh). A no-op on cookie, so callers never
   * have to ask which mode they are in.
   */
  captureTokens(tokens: AuthTokens | undefined): Promise<void>;

  /**
   * Whether it is worth asking the server who we are on launch. Cookie mode
   * cannot see its own httpOnly cookies, so the only way to know is to ask;
   * bearer mode knows for free and skips a doomed round trip.
   */
  canAttemptSession(): Promise<boolean>;

  /**
   * Destroy the session from this side. Cookie mode has to ask the server (only
   * it can clear an httpOnly cookie); bearer mode just forgets the tokens —
   * there is no server call to make.
   *
   * Best-effort by contract: it must never throw, because the caller is already
   * on its way to the login screen and has nothing useful to do with a failure.
   */
  endSession(): Promise<void>;

  /**
   * Whether this device is still signed in after it changes the account password
   * itself.
   *
   * `PATCH /me/password` revokes every token minted before it — this device's own
   * included — and hands the caller a replacement pair **as cookies only**: the
   * backend will not put a token in a response body. Cookie mode receives them
   * and carries on. Bearer mode cannot, so its stored pair is dead the moment the
   * 200 lands and it has to sign in again with the new password
   * (`authService.changePassword` does). See api-doc/me/password.md.
   */
  readonly passwordChangeKeepsSession: boolean;

  readonly paths: AuthPaths;
}

// ─── Cookie (web) ─────────────────────────────────────────────────────────────

const NO_HEADERS: Record<string, string> = {};

export const cookieAuthStrategy: AuthStrategy = {
  mode: 'cookie',

  async authHeaders() {
    return NO_HEADERS;
  },

  credentials: 'include',

  async refresh() {
    // NB: the endpoint is `/auth/browser/refresh` — there is no `/auth/refresh`.
    //
    // The whole `/auth/browser/*` namespace sits behind `requireJsonContent`, a
    // CSRF mitigation: without this header the answer is `400 VALIDATION_ERROR`
    // and every refresh fails. The header is the requirement; there is no body
    // to send. See api-doc/auth/README.md (POST /auth/browser/refresh).
    const res = await fetch(`${BASE_URL}/auth/browser/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw await buildApiError(res);
  },

  async captureTokens() {
    // Cookie endpoints never return a `tokens` key — the credential arrived in
    // `Set-Cookie` and is already installed. Nothing to do, deliberately.
  },

  async canAttemptSession() {
    // httpOnly cookies are invisible to script. "Do I have a session?" is only
    // answerable by asking the server, so always try.
    return true;
  },

  async endSession() {
    try {
      await fetch(`${BASE_URL}/auth/logout`, { method: 'POST', credentials: 'include' });
    } catch {
      // best-effort
    }
  },

  // The replacement cookies arrive on the password change's own response.
  passwordChangeKeepsSession: true,

  paths: {
    login: '/auth/login',
    register: '/auth/register',
    addRole: '/auth/add-role',
    authMe: (role) => `/auth/auth-me/${role}`,
    workspace: '/auth/workspace',
    switchWorkspace: '/auth/switch-workspace',
    handoffRedeem: '/auth/handoff/redeem',
  },
};

// ─── Bearer (native, and the VITE_FORCE_MOBILE_AUTH dev path) ─────────────────

export const bearerAuthStrategy: AuthStrategy = {
  mode: 'bearer',

  async authHeaders() {
    const tokens = await tokenStore.get();
    // No tokens yet is normal, not an error: login and register are themselves
    // unauthenticated requests. Sending nothing lets the server answer
    // `AUTH_MISSING_TOKEN`, which the caller already knows how to handle.
    return tokens ? { Authorization: `Bearer ${tokens.accessToken}` } : NO_HEADERS;
  },

  // Not 'same-origin': under a custom Capacitor hostname every API call is
  // cross-origin, and sending credentials would make the CORS contract stricter
  // than it needs to be for a transport that carries no cookies at all.
  credentials: 'omit',

  async refresh() {
    const current = await tokenStore.get();
    if (!current) {
      // Nothing to present. Fail with the code the server would have used, so
      // the caller's error table needs no special case for "we never had a
      // token" versus "the server rejected the one we had".
      throw new ApiError(401, 'AUTH_MISSING_TOKEN', 'No refresh token stored');
    }

    const res = await fetch(`${BASE_URL}/auth/mobile/refresh`, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      // The REFRESH token, not the access token. Posting the access token here
      // is refused with `AUTH_REFRESH_TOKEN_INVALID` — which is what that code
      // almost always means in development.
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    });
    if (!res.ok) throw await buildApiError(res);

    const body = (await res.json()) as { data?: { tokens?: unknown }; tokens?: unknown };
    // Tolerate both the envelope and a bare payload, exactly as `unwrapEnvelope`
    // does elsewhere — this path cannot import it without a cycle.
    const tokens = body.data?.tokens ?? body.tokens;
    if (!isUsableWireTokens(tokens)) {
      // A 200 without a usable pair would otherwise leave us retrying forever on
      // the old, expired access token.
      throw new ApiError(401, 'REFRESH_FAILED', 'Refresh response carried no usable tokens');
    }

    // BOTH tokens, always. Refresh re-issues the refresh token at full lifetime,
    // and that re-issue is the entire sliding-window mechanism: keep the old one
    // and the session hard-expires 30 days after login instead of 30 days after
    // last use.
    //
    // Note also that success is the HTTP status, never a string comparison — a
    // JWT's `iat` is in whole seconds, so a refresh in the same second as the
    // last mint returns a byte-identical token. That is correct and means
    // nothing is wrong.
    await tokenStore.set(tokens);
  },

  async captureTokens(tokens) {
    if (tokens === undefined) return;
    if (!isUsableWireTokens(tokens)) {
      // Dropped rather than thrown: the caller has a live session in hand and no
      // useful recovery, while storing this would break the NEXT request instead
      // of this one. Loud because it can only mean the envelope changed shape.
      console.error('[auth] response carried an unusable tokens envelope — not stored', tokens);
      return;
    }
    await tokenStore.set(tokens);
  },

  async canAttemptSession() {
    return (await tokenStore.get()) !== null;
  },

  async endSession() {
    // No server call: the mobile namespace sets no cookie, so discarding the
    // pair IS the logout. Nothing can throw here.
    await tokenStore.clear();
  },

  // There is no mobile twin of `/me/password` that returns `data.tokens`, and the
  // stored refresh token predates the change, so a refresh cannot rescue it either.
  passwordChangeKeepsSession: false,

  paths: {
    login: '/auth/mobile/login',
    register: '/auth/mobile/register',
    addRole: '/auth/mobile/add-role',
    authMe: (role) => `/auth/mobile/auth-me/${role}`,
    workspace: '/auth/mobile/workspace',
    switchWorkspace: '/auth/mobile/switch-workspace',
    handoffRedeem: '/auth/mobile/handoff/redeem',
  },
};

/**
 * The active transport. Resolved once at module load — the platform cannot
 * change under a running app, and a stable object keeps `api.ts` free of
 * per-request selection logic.
 */
export const authStrategy: AuthStrategy = useBearerAuth
  ? bearerAuthStrategy
  : cookieAuthStrategy;
