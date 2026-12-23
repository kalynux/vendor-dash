// ─── The request path ─────────────────────────────────────────────────────────
//
// One core, two transports. Which headers go out, whether cookies are sent, and
// how a session is renewed are all answered by `authStrategy`
// (src/platform/auth/strategy.ts) — this file never asks what platform it is on.
// That is what keeps the subtle part below, the single-flight refresh queue,
// written once instead of forked per transport.
//
// The low-level primitives (`BASE_URL`, `unwrapEnvelope`, `errorFromBody`) moved
// to `./http` to break the cycle between this file and the strategy. They are
// re-exported here so every existing import site still resolves.

import { ApiError } from '@/types/api';
import { BASE_URL, buildApiError } from './http';
import { authStrategy } from '@/platform/auth/strategy';
import { refreshSession } from '@/platform/auth/refreshScheduler';

export { BASE_URL, unwrapEnvelope, errorFromBody } from './http';

// ─── Refresh queue ────────────────────────────────────────────────────────────
// Ensures only one token refresh is in-flight at a time.
// All concurrent 401s are held and resolved/rejected after the refresh settles.

type QueueItem = {
    resolve: () => void;
    reject: (err: ApiError) => void;
};

let isRefreshing = false;
let pendingQueue: QueueItem[] = [];

function flushQueue(err?: ApiError) {
    pendingQueue.forEach((item) => {
        if (err) item.reject(err);
        else item.resolve();
    });
    pendingQueue = [];
}

// Hard logout: end the session on whichever transport is active, then tell the
// app. `endSession()` clears the server's cookies on web and forgets the stored
// pair on native — the strategy owns that difference, not this file.
//
// The error code rides along as `detail.code`, so the listener can tell the
// vendor *why* — a closed shop (`AUTH_ROLE_CLOSED`) should not look like an
// ordinary expired session.
async function hardLogout(cause?: ApiError): Promise<void> {
    await authStrategy.endSession();
    // Signal to the app that auth is gone
    window.dispatchEvent(
        new CustomEvent<AuthLogoutDetail>('auth:logout', {
            detail: { code: cause?.code ?? null, hint: hintOf(cause) },
        }),
    );
}

/**
 * `detail` of the `auth:logout` event: the error code that ended the session,
 * when known, and its `details.hint` — `AUTH_WORKSPACE_UNAVAILABLE` means four
 * different things and only the hint says which.
 */
export interface AuthLogoutDetail {
    code: string | null;
    hint?: string | null;
}

/** `error.details.hint`, when the server sent one. */
export function hintOf(err: unknown): string | null {
    if (!(err instanceof ApiError)) return null;
    const hint = err.detailsObject?.hint;
    return typeof hint === 'string' ? hint : null;
}

// ─── Terminal vs. recoverable auth failures ───────────────────────────────────

/**
 * 401s that no refresh can fix. Branch on `error.code`, never on the status —
 * the status is the same for the one case that IS recoverable.
 *
 * `AUTH_TOKEN_EXPIRED` is deliberately absent: it is the only non-terminal one,
 * and it means *refresh now*. Anything not listed here also falls through to the
 * refresh attempt, which is the conservative direction — an unrecognised code
 * costs one doomed round trip rather than signing someone out by surprise.
 *
 * See api-doc/auth/README.md §3 ("Terminal — sign the user out").
 */
const TERMINAL_401_CODES: ReadonlySet<string> = new Set([
    // No token and no refresh credential — refreshing cannot help.
    'AUTH_MISSING_TOKEN',
    // The refresh token itself was rejected. In development this most often
    // means the ACCESS token was posted to the refresh endpoint.
    'AUTH_REFRESH_TOKEN_INVALID',
    // Refresh unavailable or already failed.
    'AUTH_SESSION_EXPIRED',
    // Tampered or wrongly-signed.
    'AUTH_TOKEN_INVALID',
    // The password changed, and BOTH credential paths refuse every token minted
    // before it — the refresh credential included. Do not retry. Worth
    // surfacing verbatim: to someone who did not change their own password, it
    // is the first sign that somebody else did.
    'AUTH_PASSWORD_CHANGED',
    // The 90-day absolute session cap. Enforced at BOTH the refresh rotation and
    // the auth middleware, precisely so `auth-me` and `add-role` cannot be used
    // to walk past it — so a refresh-and-retry is guaranteed to fail twice.
    // `auth_time` is copied, not re-stamped, by every non-credential path; only a
    // real sign-in, a registration, a magic-link redemption or a password change
    // resets the clock. See api-doc/auth/README.md §2.
    'AUTH_SESSION_CAP_REACHED',
    'AUTH_USER_NOT_FOUND',
    // 404 on `add-role`, 401 everywhere else.
    'AUTH_ACCOUNT_NOT_FOUND',
    // The token names a role with no profile behind it.
    'AUTH_ROLE_PROFILE_NOT_FOUND',
    // Team accounts: the session names a seat that does not exist, is not this
    // person's, or is of another business type. "Sign in again" — a refresh
    // carries the same seat and would be refused the same way.
    'AUTH_TEAM_SESSION_INVALID',
]);

/**
 * 403s that are equally unrecoverable, and which therefore must also end the
 * session rather than surface as an ordinary request failure.
 *
 * ⚠ These need their own set because the terminal check runs per-status.
 * `AUTH_ACCOUNT_SUSPENDED` sat in the 401 list for a long time and was dead
 * code the whole time: it is a 403, and only 401s were ever tested against the
 * list.
 *
 * `AUTH_ROLE_NOT_FOUND` is deliberately NOT here. It means "wrong active role
 * for this endpoint", which a single mis-aimed request can produce without the
 * session being over — signing out on it would be a surprise logout.
 */
const TERMINAL_403_CODES: ReadonlySet<string> = new Set([
    // Irreversible.
    'AUTH_ACCOUNT_CLOSED',
    'AUTH_ACCOUNT_SUSPENDED',
    // The vendor *role* is suspended. The same account's other roles still work,
    // but this dashboard only ever acts as a vendor, so there is nothing here to
    // switch to — the session is over as far as this app is concerned.
    'AUTH_VENDOR_SUSPENDED',
    // The vendor *role* was closed (ADR-A10) — by the vendor, from this device
    // or another. Irreversible, and raised by the refresh as well, so refreshing
    // can never help. The person's other roles still work, just not here.
    'AUTH_ROLE_CLOSED',
    // Team accounts: the owner suspended or removed this person's seat. Takes
    // effect on the next request, on every route and on the refresh — so the
    // seat's session is over. The person goes back to choosing a workspace;
    // their other workspaces are untouched (api-doc/auth/workspaces.md).
    'AUTH_TEAM_MEMBER_SUSPENDED',
    'AUTH_TEAM_MEMBER_REMOVED',
]);

/**
 * `403 AUTH_WORKSPACE_UNAVAILABLE` ends the session only for one hint.
 *
 * `business_unavailable` (O-26): an administrator suspended the business
 * owner's own account, and the server refuses every request and every refresh
 * of this team until the owner is reinstated — including `/me/workspaces` and
 * the switch, so there is nothing left to do from this session.
 *
 * Every other hint is an ordinary refusal of ONE request and must not sign
 * anyone out: `team_workspace_required` (staff settings from an own workspace),
 * `own_workspace_required` (referral program from a staff seat), and the
 * sign-in hints, which never reach this path because sign-in is a public call.
 */
function isTerminal403(err: ApiError): boolean {
    if (TERMINAL_403_CODES.has(err.code)) return true;
    return err.code === 'AUTH_WORKSPACE_UNAVAILABLE' && hintOf(err) === 'business_unavailable';
}

/**
 * Classify an auth failure.
 *
 * ⚠ Returns the parsed `ApiError` whether or not it was terminal, because a
 * `Response` body can only be read once. The 403 caller re-throws this same
 * object rather than calling `buildApiError` again — a second read yields an
 * empty body, which would silently downgrade a real error code to the bare
 * status and lose the message with it.
 */
async function classifyAuthError(
    res: Response,
): Promise<{ err: ApiError; terminal: boolean }> {
    const err = await buildApiError(res);
    const terminal = res.status === 403 ? isTerminal403(err) : TERMINAL_401_CODES.has(err.code);
    if (!terminal) return { err, terminal: false };
    // Anything parked behind an in-flight refresh is dead too — the same rule
    // refuses every credential this session holds.
    isRefreshing = false;
    flushQueue(err);
    await hardLogout(err);
    return { err, terminal: true };
}

/**
 * Run the shared single-flight refresh, then hand back a retry of the original
 * request. Written once and used by both the JSON and the multipart paths, which
 * is the whole reason it is a function rather than two copies of a `try`.
 */
async function refreshThenRetry<T>(retry: () => Promise<T>): Promise<T> {
    // If another refresh is already in flight, queue this request behind it.
    if (isRefreshing) {
        return new Promise<T>((resolve, reject) => {
            pendingQueue.push({
                resolve: () => retry().then(resolve).catch(reject),
                reject,
            });
        });
    }

    isRefreshing = true;
    try {
        // `refreshSession()`, not `authStrategy.refresh()` directly: the proactive
        // scheduler (P2.5) owns the single-flight lock, and both callers have to
        // share it. With two locks, a resume-triggered refresh and a 401-triggered
        // one can run at once — and the second posts a refresh token the first has
        // already rotated away, signing the user out for reasons nothing in the
        // logs explains. The queue below is a different thing: it holds the
        // *requests* that 401'd, and stays here.
        await refreshSession();
        isRefreshing = false;
        flushQueue(); // resolve all queued requests
        return await retry();
    } catch (refreshErr) {
        isRefreshing = false;
        const apiErr =
            refreshErr instanceof ApiError
                ? refreshErr
                : new ApiError(401, 'REFRESH_FAILED', 'Session expired');
        flushQueue(apiErr); // reject all queued requests
        await hardLogout(apiErr);
        throw apiErr;
    }
}

// ─── Core request function ────────────────────────────────────────────────────

async function request<T>(
    path: string,
    init: RequestInit = {},
    isRetry = false,
): Promise<T> {
    const url = `${BASE_URL}${path}`;

    const res = await fetch(url, {
        ...init,
        credentials: authStrategy.credentials,
        headers: {
            'Content-Type': 'application/json',
            ...(await authStrategy.authHeaders()),
            ...(init.headers ?? {}),
        },
    });

    if (res.status === 401 && !isRetry) {
        const { err, terminal } = await classifyAuthError(res);
        if (terminal) throw err;
        return refreshThenRetry(() => request<T>(path, init, true));
    }

    // A 403 never warrants a refresh — the credential was read fine, the account
    // or role is simply not allowed. Only the handful of codes that mean "this
    // session is over" end it; every other 403 is thrown as an ordinary error.
    if (res.status === 403) {
        throw (await classifyAuthError(res)).err;
    }

    if (!res.ok) {
        throw await buildApiError(res);
    }

    // 204 No Content
    if (res.status === 204) return undefined as T;

    return res.json() as Promise<T>;
}

// ─── Raw-body request function ───────────────────────────────────────────────
// For routes that answer the bytes of a file rather than a JSON envelope. The
// only one today is the KYC document content route, whose whole purpose is to
// be the authorized door to a private-tree file (`url` is `null` on those by
// construction — see api-doc/vendor/identity-verification.md).
//
// It cannot reuse `request()` because that ends in `res.json()`, and it must not
// be a bare `fetch` because the 401 refresh-and-retry has to apply here too: a
// verification screen showing four documents fires four of these at once, and a
// 15-minute access token expiring between page loads is the ordinary case.

async function requestBlob(path: string, isRetry = false): Promise<Blob> {
    const url = `${BASE_URL}${path}`;

    const res = await fetch(url, {
        method: 'GET',
        credentials: authStrategy.credentials,
        // No `Content-Type` — there is no request body, and the response type is
        // whatever the stored file was.
        headers: await authStrategy.authHeaders(),
    });

    if (res.status === 401 && !isRetry) {
        const { err, terminal } = await classifyAuthError(res);
        if (terminal) throw err;
        return refreshThenRetry(() => requestBlob(path, true));
    }

    if (res.status === 403) {
        throw (await classifyAuthError(res)).err;
    }

    // An error on this route still answers the ordinary JSON envelope, so
    // `buildApiError` reads it correctly and the caller gets a real `code`
    // (`KYC_DOCUMENT_NOT_FOUND`, `STORAGE_DOWNLOAD_NOT_SUPPORTED`) rather than a
    // bare status.
    if (!res.ok) {
        throw await buildApiError(res);
    }

    return res.blob();
}

// ─── Multipart request function ──────────────────────────────────────────────
// Used for file uploads. Does NOT set Content-Type — the browser sets it
// automatically with the correct multipart/form-data boundary.

async function requestFormData<T>(
    path: string,
    method: 'POST' | 'PUT' | 'PATCH',
    body: FormData,
    isRetry = false,
): Promise<T> {
    const url = `${BASE_URL}${path}`;

    const res = await fetch(url, {
        method,
        credentials: authStrategy.credentials,
        // No Content-Type header — browser sets multipart/form-data with boundary
        headers: await authStrategy.authHeaders(),
        body,
    });

    if (res.status === 401 && !isRetry) {
        const { err, terminal } = await classifyAuthError(res);
        if (terminal) throw err;
        return refreshThenRetry(() => requestFormData<T>(path, method, body, true));
    }

    if (res.status === 403) {
        throw (await classifyAuthError(res)).err;
    }

    if (!res.ok) {
        throw await buildApiError(res);
    }

    if (res.status === 204) return undefined as T;

    return res.json() as Promise<T>;
}

// ─── XHR support ──────────────────────────────────────────────────────────────

/**
 * Apply the active transport's credentials to a raw `XMLHttpRequest`.
 *
 * `files.service.ts` uploads through XHR rather than `fetch` because it is the
 * only way to get `upload.onprogress`, and the media UI reports real byte
 * progress. That path therefore cannot go through `request()` and needs the same
 * auth applied by hand — this is the one seam where that is allowed.
 *
 * **Must be called after `xhr.open()`**: `setRequestHeader` throws otherwise.
 */
export async function authorizeXhr(xhr: XMLHttpRequest): Promise<void> {
    xhr.withCredentials = authStrategy.credentials === 'include';
    const headers = await authStrategy.authHeaders();
    for (const [name, value] of Object.entries(headers)) {
        xhr.setRequestHeader(name, value);
    }
}

/**
 * Refresh the session once, for the XHR upload path.
 *
 * A large upload over a slow connection can outlive a 15-minute access token, so
 * a 401 there is a real case rather than a theoretical one. Shares the same
 * single-flight lock as `fetch`, so an upload and a page load racing a dead
 * token perform one refresh between them, not two.
 *
 * Returns `true` when the caller should retry, `false` when the session is over
 * (in which case the logout has already been dispatched).
 */
export async function refreshForXhr(): Promise<boolean> {
    try {
        await refreshThenRetry(async () => undefined);
        return true;
    } catch {
        return false;
    }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export const api = {
    get<T>(path: string): Promise<T> {
        return request<T>(path, { method: 'GET' });
    },

    /**
     * GET a raw file body rather than a JSON envelope, with the same auth and
     * refresh-retry as every other call. See `requestBlob`.
     */
    getBlob(path: string): Promise<Blob> {
        return requestBlob(path);
    },

    post<T>(path: string, body?: unknown): Promise<T> {
        return request<T>(path, {
            method: 'POST',
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    },

    /**
     * POST to a route whose body IS the credential — sign-in, a workspace
     * ticket, a handoff code. Its answer is returned or thrown as-is.
     *
     * Not `post()`: that path treats a 401 as "the access token expired" and
     * refreshes, and a terminal 403 as "the session is over" and signs out.
     * Neither is true here. A wrong password (`401 AUTH_INVALID_CREDENTIALS`)
     * used to set off a doomed refresh whose own error — "Please sign in to
     * continue" — was what the vendor saw; a spent ticket would have done the
     * same. The screen that made the call decides what each answer means.
     */
    async postPublic<T>(path: string, body: unknown): Promise<T> {
        const res = await fetch(`${BASE_URL}${path}`, {
            method: 'POST',
            credentials: authStrategy.credentials,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        if (!res.ok) throw await buildApiError(res);
        return res.json() as Promise<T>;
    },

    /**
     * GET with no session and no refresh — for a public page that may be
     * opened by someone with no account here (a team invitation's preview).
     */
    async getPublic<T>(path: string): Promise<T> {
        const res = await fetch(`${BASE_URL}${path}`, {
            method: 'GET',
            credentials: authStrategy.credentials,
        });
        if (!res.ok) throw await buildApiError(res);
        return res.json() as Promise<T>;
    },

    /**
     * POST with this device's session, but with no refresh and no sign-out:
     * a 401 or 403 is thrown as it came. For a screen that only TRIES the
     * session it may or may not have — accepting a team invitation, where
     * "nobody is signed in here" must show a sign-in form, never send the
     * visitor to `/login` and lose the invitation.
     */
    async postTrySession<T>(path: string, body?: unknown): Promise<T> {
        const res = await fetch(`${BASE_URL}${path}`, {
            method: 'POST',
            credentials: authStrategy.credentials,
            headers: { 'Content-Type': 'application/json', ...(await authStrategy.authHeaders()) },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) throw await buildApiError(res);
        return res.json() as Promise<T>;
    },

    patch<T>(path: string, body?: unknown): Promise<T> {
        return request<T>(path, {
            method: 'PATCH',
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    },

    put<T>(path: string, body?: unknown): Promise<T> {
        return request<T>(path, {
            method: 'PUT',
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    },

    delete<T>(path: string, body?: unknown): Promise<T> {
        return request<T>(path, {
            method: 'DELETE',
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    },

    postFormData<T>(path: string, body: FormData): Promise<T> {
        return requestFormData<T>(path, 'POST', body);
    },

    putFormData<T>(path: string, body: FormData): Promise<T> {
        return requestFormData<T>(path, 'PUT', body);
    },

    patchFormData<T>(path: string, body: FormData): Promise<T> {
        return requestFormData<T>(path, 'PATCH', body);
    },
};
