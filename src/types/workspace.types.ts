// ─── Team accounts: workspaces and the session's team context ────────────────
//
// Contract: api-doc/auth/workspaces.md (copied from the backend's `team-accounts`
// branch) and api-doc/FRONTEND-CHANGELOG-team-accounts.md § Vendor dashboard.
//
// One person can work in several places — their own shop, a shop as staff, an
// agency, their own customer account. Each is a *workspace*. Sign-in became
// "sign in, then choose a workspace"; an owner with one workspace sees nothing
// new.

import type { FileRef } from './file.types';
import type { AuthMeVendorResponse } from './api';

/** Which app a workspace lives in. Only `vendor` ones are listed to this app. */
export type WorkspaceApp = 'customer' | 'vendor' | 'agency' | 'agent';

/**
 * Why a listed workspace cannot be entered now.
 *
 * `business_unavailable` — an administrator suspended the business OWNER's own
 * account; the whole team is locked out until the owner is reinstated (O-26).
 * A seat's own suspension (`suspended`) wins when both apply — the server
 * already sends that one, so the app shows whatever it gets.
 */
export type WorkspaceUnavailableReason = 'suspended' | 'business_suspended' | 'business_unavailable';

export interface Workspace {
  /**
   * Opaque. `own:vendor` for the person's own shop, `team:<memberId>` for a
   * seat. Never build one — only send back ids the server gave.
   */
  id: string;
  kind: 'own' | 'team';
  role: string;
  app: WorkspaceApp;
  businessId?: string;
  /** The Store's name (a provider has none — then the account's display name). */
  businessName?: string;
  logo?: FileRef | null;
  /** Team seats only: the roles the person holds there, in their language. */
  roleLabels?: string[];
  available: boolean;
  /** Present only when `available` is `false`. */
  reason?: WorkspaceUnavailableReason;
  /** Only on `GET /me/workspaces`: the session's own workspace. */
  current?: boolean;
}

/** `{ step: "handoff", handoff }` — the chosen workspace lives in another app. */
export interface WorkspaceHandoff {
  app: WorkspaceApp;
  /** `null` when the server has no address for that app — say "open the other app". */
  url: string | null;
}

/** `{ step: "choose_workspace", … }` from login. No cookie, no tokens. */
export interface ChooseWorkspaceAnswer {
  step: 'choose_workspace';
  /** 5 minutes, single use — spent by the attempt whatever the outcome. */
  ticket: string;
  ticketExpiresIn: number;
  workspaces: Workspace[];
}

/**
 * What signing in, choosing, switching or redeeming a code can come back with.
 *
 * `session` is the ordinary answer (no `step` on the wire); the two others set
 * no cookie and return no tokens.
 */
export type WorkspaceOutcome =
  | { kind: 'session'; session: AuthMeVendorResponse }
  | { kind: 'choose'; ticket: string; expiresAt: number; workspaces: Workspace[] }
  | { kind: 'handoff'; handoff: WorkspaceHandoff };

/** `GET /me/workspaces?app=vendor`. */
export interface WorkspaceList {
  current: string | null;
  workspaces: Workspace[];
}

/** `GET /me/team-context` — what THIS session may do inside its business. */
export interface TeamContext {
  workspaceId: string;
  /** `true` for the owner (and for any non-team session). */
  isOwner: boolean;
  roleLabels: string[];
  /** Permission keys, e.g. `catalog.manage`. An owner holds all of them. */
  permissions: string[];
  scope: {
    all: boolean;
    locations?: { kind: string; id: string }[];
    includeUnlocated?: boolean;
  };
  topics: string[];
}
