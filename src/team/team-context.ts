import { createContext, useContext } from 'react';

import type { TeamContext, Workspace } from '@/types/workspace.types';

/**
 * The permission keys that open the file library (owner decision O-25).
 *
 * A team member can always UPLOAD — product photos, the store logo, a ticket
 * attachment, a video — and read the storage meter. Listing, viewing, renaming
 * and deleting library files needs one of these; without them the server
 * answers `403 AUTH_TEAM_PERMISSION_FORBIDDEN` with `details.required` set to
 * exactly these keys joined by `|` (api-doc/vendor/storage.md § Team members).
 */
export const FILE_LIBRARY_KEYS = ['catalog.manage', 'store.edit', 'listings.manage'] as const;

export interface TeamContextValue {
  /** `GET /me/team-context`, or `null` while loading / when the server has no such route. */
  context: TeamContext | null;
  /**
   * `true` once `GET /me/team-context` has answered or failed. Owner-only
   * features that would ASK the server (the assistant alerts) wait for it, so a
   * team member never fires a request that can only be refused.
   */
  ready: boolean;
  /**
   * `false` only for a team member's session. While the context is unknown
   * this is `true`: an owner must never see a feature flicker away, and the
   * server refuses a staff session on every route anyway.
   */
  isOwner: boolean;
  /** Whether this session holds a permission key. Always `true` for an owner. */
  can: (permission: string) => boolean;
  /** Whether the media library (list, details, rename, delete) is open to this session. */
  canUseFileLibrary: boolean;
  /**
   * The vendor workspaces this person can open (`GET /me/workspaces?app=vendor`),
   * for the header switcher. `null` until loaded; the switcher only appears
   * with more than one, so an owner with one shop sees nothing new.
   */
  workspaces: Workspace[] | null;
  /**
   * Ask the server for the workspace list again — after something changed it
   * from this tab (leaving a team), so the header switcher drops the shop at
   * once instead of at the next page load.
   */
  refreshWorkspaces: () => void;
}

const NOOP = () => undefined;

const OWNER_DEFAULT: TeamContextValue = {
  context: null,
  ready: false,
  isOwner: true,
  can: () => true,
  canUseFileLibrary: true,
  workspaces: null,
  refreshWorkspaces: NOOP,
};

export const TeamContextContext = createContext<TeamContextValue>(OWNER_DEFAULT);

export function useTeamContext(): TeamContextValue {
  return useContext(TeamContextContext);
}

/**
 * Build the value from a loaded context. Kept pure so the rule is in one place.
 *
 * `staffHint`: the session itself says it is a team member's (see
 * `sessionIsStaff`). Until the context answers, such a session holds no key at
 * all — so nothing that could only be refused is shown or fetched — instead of
 * the owner default an owner needs to never see a screen flicker away.
 */
export function teamContextValue(
  context: TeamContext | null,
  workspaces: Workspace[] | null,
  ready = context !== null,
  staffHint = false,
  refreshWorkspaces: () => void = NOOP,
): TeamContextValue {
  if (!context && staffHint) {
    return { context, ready, isOwner: false, can: () => false, canUseFileLibrary: false, workspaces, refreshWorkspaces };
  }
  if (!context || context.isOwner) {
    return { ...OWNER_DEFAULT, context, workspaces, ready, refreshWorkspaces };
  }
  const held = new Set(context.permissions ?? []);
  return {
    context,
    ready,
    isOwner: false,
    can: (permission) => held.has(permission),
    canUseFileLibrary: FILE_LIBRARY_KEYS.some((key) => held.has(key)),
    workspaces,
    refreshWorkspaces,
  };
}

/**
 * Whether an error is the server refusing the file library to a team member.
 * Shown as "You don't have access" — never a sign-out.
 */
export function isFileLibraryForbidden(err: unknown): boolean {
  return isPermissionForbidden(err, (required) => FILE_LIBRARY_KEYS.some((key) => required.includes(key)));
}

/** Whether an error is the server refusing a team member something only the owner may see. */
export function isOwnerOnlyForbidden(err: unknown): boolean {
  return isPermissionForbidden(err, (required) => required === 'owner');
}

function isPermissionForbidden(err: unknown, match: (required: string) => boolean): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; detailsObject?: Record<string, unknown> };
  if (e.code !== 'AUTH_TEAM_PERMISSION_FORBIDDEN') return false;
  const required = e.detailsObject?.required;
  return typeof required === 'string' && match(required);
}
