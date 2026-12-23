// ─── Team accounts: the owner's team screen and the invitee's page ───────────
//
// Contract: api-doc/vendor/team.md (owner side, `/api/vendor/team/*`) and
// api-doc/auth/workspaces.md § Invitations (the invitee's side,
// `/api/team-invitations/:token/*`). The agency dashboard speaks the same API
// under `/api/agency/team`.

import type { FileRef } from './file.types';

// ─── Members ──────────────────────────────────────────────────────────────────

export type TeamMemberStatus = 'invited' | 'active' | 'suspended' | 'removed';

/** A role as SENT: a preset by key, or one of the shop's own roles. */
export type TeamRoleAssignment = { kind: 'preset'; key: string } | { kind: 'custom'; roleId: string };

/** A role as READ on a member: the assignment plus its label. */
export type TeamMemberRole = TeamRoleAssignment & { label?: string };

export interface TeamScopeLocation {
  kind: 'vendor_address' | 'agency_depot';
  id: string;
  /** Required for an `agency_depot` — `GET /locations` → `agency_id`. */
  agencyId?: string;
}

/**
 * Where a member works. `all: true` = every location, now and later.
 * `includeUnlocated` = "Online & services" (digital products, bookings,
 * listings). An empty scope is refused (`400 VALIDATION_ERROR`).
 */
export interface TeamScope {
  all: boolean;
  locations?: TeamScopeLocation[];
  includeUnlocated?: boolean;
}

export type TeamSuspensionReason = 'owner' | 'plan_quota' | 'admin' | (string & {});

export interface TeamMember {
  id: string;
  status: TeamMemberStatus;
  /** Invitations only: `false` once it expired (the status still says `invited`). */
  invitationLive: boolean | null;
  displayName: string | null;
  avatar: FileRef | null;
  roles: TeamMemberRole[];
  roleLabels: string[];
  scope: TeamScope;
  scopeSummary?: { all: boolean; locations: number; includeUnlocated?: boolean };
  extraTopics: string[];
  /** Whether the person connected WhatsApp / Telegram — the "not connected" hint. */
  channels: { whatsapp: boolean; telegram: boolean } | null;
  invite: {
    channel: TeamInviteChannel;
    address: string;
    expiresAt: string;
    sentAt: string | null;
    resendCount: number;
  } | null;
  joinedAt: string | null;
  suspension: { at: string; reason: TeamSuspensionReason; bySource?: string | null; byName?: string | null } | null;
  ended: { at: string; reason: string; note?: string | null } | null;
  createdAt: string;
}

export interface TeamPageMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface TeamMemberPage {
  members: TeamMember[];
  meta: TeamPageMeta;
}

export interface TeamSeats {
  /** Active + suspended members + invitations that have not expired. */
  used: number;
  members: number;
  pendingInvites: number;
  /** The plan's staff limit; `0` = the plan allows no staff (never unlimited). */
  limit: number;
}

// ─── Catalog ──────────────────────────────────────────────────────────────────

/** `GET /locations`: the shop's addresses, agency depots holding its stock, "Online & services". */
export interface TeamLocation {
  kind: 'vendor_address' | 'agency_depot' | 'unlocated';
  id: string;
  agency_id?: string;
  label: string | null;
  city: string | null;
  region: string | null;
}

export interface TeamPermission {
  key: string;
  label: string;
  description: string;
  /** Never in a preset — given by name through a role of the shop's own. */
  financial: boolean;
  locationScoped?: boolean;
  locationRule?: string | null;
  kind?: string;
  coveredTopics?: string[];
}

export interface TeamTopic {
  key: string;
  permission: string;
  financial?: boolean;
  locationMatch?: string | null;
}

export interface TeamCatalog {
  permissions: TeamPermission[];
  topics: TeamTopic[];
}

export interface TeamPreset {
  kind: 'preset';
  key: string;
  labels: Partial<Record<'en' | 'fr' | 'pt' | 'es' | 'ar', string>>;
  description: string;
  permissions: string[];
}

export interface TeamCustomRole {
  kind: 'custom';
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  membersCount: number;
}

export interface TeamRoles {
  presets: TeamPreset[];
  custom: TeamCustomRole[];
}

export interface TeamRoleInput {
  name: string;
  description?: string | null;
  permissions: string[];
}

// ─── Invitations (owner side) ─────────────────────────────────────────────────

/** WhatsApp exists on the wire but is switched off until Meta approves the template — this app sends email only. */
export type TeamInviteChannel = 'email' | 'whatsapp';

export interface TeamInviteInput {
  channel: TeamInviteChannel;
  address: string;
  roles: TeamRoleAssignment[];
  scope: TeamScope;
  extraTopics?: string[];
}

export interface TeamMemberPatch {
  roles?: TeamRoleAssignment[];
  scope?: TeamScope;
  extraTopics?: string[];
}

export interface TeamInviteResult {
  member: TeamMember;
  /** The invitation exists either way; on `failed`, offer Resend. */
  delivery: 'sent' | 'failed';
}

// ─── Activity ─────────────────────────────────────────────────────────────────

export interface TeamActivityRow {
  id: string;
  kind: 'activity' | 'team_event';
  at: string;
  actor: {
    kind: 'owner' | 'member' | 'admin' | 'system';
    userId: string | null;
    memberId: string | null;
    name: string | null;
  };
  permission: { key: string; label: string } | null;
  activity: {
    method: string;
    route: string;
    statusCode: number;
    outcome: 'success' | 'refused' | 'failed';
  } | null;
  event: {
    type: string;
    memberId: string | null;
    memberName: string | null;
  } | null;
}

/** Unknown query parameters are a `400` — only these exist. */
export interface TeamActivityQuery {
  memberId?: string;
  /** A permission key, or `owner_only` for the team's own changes. */
  permission?: string;
  /** `YYYY-MM-DD`; at most 90 days apart. */
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface TeamActivityPage {
  rows: TeamActivityRow[];
  meta: TeamPageMeta;
}

// ─── The invitee's side ───────────────────────────────────────────────────────

export interface TeamInvitationPreview {
  businessType: 'vendor' | 'agency';
  businessName: string;
  logo: FileRef | { id: string; url: string | null } | null;
  roleLabels: string[];
  inviterName: string | null;
  channel: TeamInviteChannel;
  maskedAddress: string;
  expiresAt: string;
  /** true → sign in with that address, then accept; false → create a password. */
  accountExists: boolean;
}

export interface TeamInvitationAccepted {
  workspaceId: string;
  memberId: string;
  businessType: 'vendor' | 'agency';
  businessId: string;
}

export interface TeamInvitationRegistered {
  ticket: string;
  ticketExpiresIn: number;
  workspaceId: string;
}

export interface TeamInvitationRegisterInput {
  password: string;
  displayName: string;
  /** Required (O-11): the same Terms checkbox as sign-up. */
  terms_accepted: true;
}
