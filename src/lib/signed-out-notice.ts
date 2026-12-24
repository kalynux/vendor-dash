import { ApiError } from '@/types/api';

/**
 * Why the vendor was just sent to `/login`, carried in router state.
 *
 * Each one is a sentence on the sign-in screen instead of what would otherwise
 * look like an ordinary expired session (or, on the phone, a toast that is gone
 * before it is read). Router state, not a query param, so a reload or a shared
 * link never shows it again.
 *
 * The SAME notice is used whether the refusal came at sign-in or later — from
 * a request, the workspace switch or the refresh — which is what "the same
 * screen as at sign-in" means for a suspended vendor.
 *
 *   shopClosed          `AUTH_ROLE_CLOSED` — the shop was closed (ADR-A10).
 *   vendorSuspended     `AUTH_VENDOR_SUSPENDED` — the platform suspended the
 *                       shop; owner and staff alike, at sign-in, on any request
 *                       and, since 2026-12-22, at refresh.
 *   businessUnavailable `AUTH_WORKSPACE_UNAVAILABLE` + `business_unavailable` —
 *                       the business owner's own account is suspended (O-26).
 *                       The person's other workspaces still work.
 *   seatSuspended       `AUTH_TEAM_MEMBER_SUSPENDED`, or the `suspended` hint at
 *                       sign-in — the owner paused this person's seat.
 *   seatRemoved         `AUTH_TEAM_MEMBER_REMOVED`.
 *   shopperAccount      `AUTH_WORKSPACE_UNAVAILABLE` + `customer_only` (since
 *                       2026-12-23) — the person's only account is a shopper
 *                       one: a former team member with no seat left (O-24), or
 *                       an ordinary shopper. Never say "now": both read it.
 *   otherApp            `AUTH_WORKSPACE_UNAVAILABLE` + `other_app` — the
 *                       person's workspaces are in another Wi-Mall app (the
 *                       agency dashboard or the agent app). Also any sign-in
 *                       hint this build does not know yet.
 *   noWorkspace         `AUTH_WORKSPACE_UNAVAILABLE` + `no_workspace`.
 */
export type SignedOutNotice =
  | 'shopClosed'
  | 'vendorSuspended'
  | 'businessUnavailable'
  | 'seatSuspended'
  | 'seatRemoved'
  | 'shopperAccount'
  | 'otherApp'
  | 'noWorkspace';

const NOTICES: ReadonlySet<SignedOutNotice> = new Set<SignedOutNotice>([
  'shopClosed',
  'vendorSuspended',
  'businessUnavailable',
  'seatSuspended',
  'seatRemoved',
  'shopperAccount',
  'otherApp',
  'noWorkspace',
]);

/**
 * `AUTH_WORKSPACE_UNAVAILABLE` hints that refuse ONE request from a session
 * that is fine — never a reason to be on the sign-in screen, so never mistaken
 * for an unknown sign-in hint (see api.ts `isTerminal403`).
 */
const REQUEST_ONLY_HINTS: ReadonlySet<string> = new Set(['team_workspace_required', 'own_workspace_required']);

/**
 * One app where the person DOES have a workspace — `details.apps` on the
 * `other_app` and `customer_only` refusals (since 2026-12-24,
 * api-doc/auth/workspaces.md). `url` is that app's plain sign-in address, or
 * `null` when the server has none: then the app is named without a link.
 */
export interface NoticeApp {
  app: 'vendor' | 'agency' | 'agent' | 'customer';
  url: string | null;
}

const NOTICE_APPS: ReadonlySet<string> = new Set(['vendor', 'agency', 'agent', 'customer']);

/**
 * `details.apps`, kept only where it is safe to show: a known app (one this
 * build cannot name is left out) and an http(s) address (anything else is
 * treated as no address). Each app once, in the server's order.
 */
export function parseNoticeApps(raw: unknown): NoticeApp[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const apps: NoticeApp[] = [];
  for (const entry of raw) {
    const app = (entry as { app?: unknown } | null)?.app;
    if (typeof app !== 'string' || !NOTICE_APPS.has(app) || seen.has(app)) continue;
    seen.add(app);
    const url = (entry as { url?: unknown }).url;
    apps.push({ app: app as NoticeApp['app'], url: typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null });
  }
  return apps;
}

export interface SignedOutState {
  notice?: SignedOutNotice;
  /** The apps to offer with `otherApp` / `shopperAccount`, when the server named them. */
  apps?: NoticeApp[];
}

export function readSignedOutNotice(state: unknown): SignedOutNotice | null {
  const notice = (state as SignedOutState | null)?.notice;
  return notice && NOTICES.has(notice) ? notice : null;
}

export function readSignedOutApps(state: unknown): NoticeApp[] {
  return parseNoticeApps((state as SignedOutState | null)?.apps);
}

/** The router state for a refusal: its notice and, when named, the apps to open. `undefined` = none. */
export function signedOutStateForError(err: unknown): SignedOutState | undefined {
  const notice = noticeForError(err);
  if (!notice) return undefined;
  const apps = appsForError(err);
  return apps.length > 0 ? { notice, apps } : { notice };
}

/** `details.apps` of a thrown error — empty when it names none. */
export function appsForError(err: unknown): NoticeApp[] {
  return err instanceof ApiError ? parseNoticeApps(err.detailsObject?.apps) : [];
}

/**
 * The notice an error code (and its `details.hint`) stands for, or `null` when
 * it is an ordinary error for the screen to show its usual way.
 *
 * Shared by the sign-in screen, the workspace picker, the handoff page and the
 * `auth:logout` listener, so one refusal always reads the same wherever it
 * surfaced.
 */
export function noticeForCode(code: string | null | undefined, hint?: string | null): SignedOutNotice | null {
  switch (code) {
    case 'AUTH_ROLE_CLOSED':
      return 'shopClosed';
    case 'AUTH_VENDOR_SUSPENDED':
      return 'vendorSuspended';
    case 'AUTH_TEAM_MEMBER_SUSPENDED':
      return 'seatSuspended';
    case 'AUTH_TEAM_MEMBER_REMOVED':
      return 'seatRemoved';
    case 'AUTH_WORKSPACE_UNAVAILABLE':
      switch (hint) {
        case 'business_unavailable':
          return 'businessUnavailable';
        case 'suspended':
          return 'seatSuspended';
        case 'customer_only':
          return 'shopperAccount';
        case 'other_app':
          return 'otherApp';
        case 'no_workspace':
          return 'noWorkspace';
        default:
          // A hint added after this build shipped reads like `other_app`
          // (backend contract, 2026-12-23). No hint at all is an ordinary error.
          return hint && !REQUEST_ONLY_HINTS.has(hint) ? 'otherApp' : null;
      }
    default:
      return null;
  }
}

/** {@link noticeForCode} for a thrown error. */
export function noticeForError(err: unknown): SignedOutNotice | null {
  if (!(err instanceof ApiError)) return null;
  const hint = err.detailsObject?.hint;
  return noticeForCode(err.code, typeof hint === 'string' ? hint : null);
}

/**
 * The public "your account is closed" screen — shown when closing the shop
 * closed the person's last role, so there is nothing left to sign in to.
 */
export const ACCOUNT_CLOSED_PATH = '/account-closed';

/** Where the workspace picker lives — reached from sign-in and from the header. */
export const WORKSPACES_PATH = '/workspaces';

/** The page another app sends a person to, with a 60-second code. */
export const HANDOFF_PATH = '/auth/handoff';

/**
 * Where a team invitation's link lands — `<app>/team-invitation?token=…`
 * (api-doc/auth/workspaces.md § Invitations). Public: the invitee may have no
 * account yet. Also an Android App Link.
 */
export const TEAM_INVITATION_PATH = '/team-invitation';
