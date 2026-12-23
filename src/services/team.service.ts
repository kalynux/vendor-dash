import { api, unwrapEnvelope } from './api';
import type {
  TeamActivityPage,
  TeamActivityQuery,
  TeamActivityRow,
  TeamCatalog,
  TeamCustomRole,
  TeamInvitationAccepted,
  TeamInvitationPreview,
  TeamInvitationRegistered,
  TeamInvitationRegisterInput,
  TeamInviteInput,
  TeamInviteResult,
  TeamLocation,
  TeamMember,
  TeamMemberPage,
  TeamMemberPatch,
  TeamMemberStatus,
  TeamPageMeta,
  TeamRoleInput,
  TeamRoles,
  TeamSeats,
} from '@/types/team.types';

/**
 * The owner's team screen — `/api/vendor/team/*` (api-doc/vendor/team.md).
 * OWNER ONLY: a staff session gets `403 AUTH_TEAM_PERMISSION_FORBIDDEN`,
 * `details.required: "owner"`.
 *
 * `api.*` returns the raw `{ success, data }` envelope; the two paged routes
 * also carry `meta` beside `data`, so they read the envelope themselves.
 */
const BASE = '/vendor/team';

/** Only the parameters that are set — the activity route answers `400` to anything else. */
function query(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') q.set(key, String(value));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

type Paged<T> = { data?: T[]; meta?: Partial<TeamPageMeta> };

function pageMeta(meta: Partial<TeamPageMeta> | undefined, count: number): TeamPageMeta {
  return {
    total: Number(meta?.total ?? count),
    page: Number(meta?.page ?? 1),
    limit: Number(meta?.limit ?? count),
    pages: Math.max(1, Number(meta?.pages ?? 1)),
  };
}

const id = (value: string) => encodeURIComponent(value);

export const teamService = {
  async listMembers(params: {
    status?: TeamMemberStatus;
    page?: number;
    limit?: number;
    lang?: string;
  }): Promise<TeamMemberPage> {
    const res = await api.get<Paged<TeamMember>>(`${BASE}/members${query(params)}`);
    const members = Array.isArray(res?.data) ? res.data : [];
    return { members, meta: pageMeta(res?.meta, members.length) };
  },

  async seats(): Promise<TeamSeats> {
    return unwrapEnvelope<TeamSeats>(await api.get(`${BASE}/seats`));
  },

  async locations(): Promise<TeamLocation[]> {
    const list = unwrapEnvelope<TeamLocation[]>(await api.get(`${BASE}/locations`));
    return Array.isArray(list) ? list : [];
  },

  async catalog(): Promise<TeamCatalog> {
    const res = unwrapEnvelope<Partial<TeamCatalog>>(await api.get(`${BASE}/permissions`));
    return {
      permissions: Array.isArray(res?.permissions) ? res.permissions : [],
      topics: Array.isArray(res?.topics) ? res.topics : [],
    };
  },

  async roles(lang?: string): Promise<TeamRoles> {
    const res = unwrapEnvelope<Partial<TeamRoles>>(await api.get(BASE + '/roles' + query({ lang })));
    return {
      presets: Array.isArray(res?.presets) ? res.presets : [],
      custom: Array.isArray(res?.custom) ? res.custom : [],
    };
  },

  async createRole(input: TeamRoleInput): Promise<TeamCustomRole> {
    return unwrapEnvelope<TeamCustomRole>(await api.post(`${BASE}/roles`, input));
  },

  async updateRole(roleId: string, input: Partial<TeamRoleInput>): Promise<TeamCustomRole> {
    return unwrapEnvelope<TeamCustomRole>(await api.patch(`${BASE}/roles/${id(roleId)}`, input));
  },

  async deleteRole(roleId: string): Promise<void> {
    await api.delete(`${BASE}/roles/${id(roleId)}`);
  },

  async invite(input: TeamInviteInput): Promise<TeamInviteResult> {
    return unwrapEnvelope<TeamInviteResult>(await api.post(`${BASE}/invitations`, input));
  },

  /** A fresh link; the old one stops working. At most 5 times. */
  async resendInvite(memberId: string): Promise<TeamInviteResult> {
    return unwrapEnvelope<TeamInviteResult>(await api.post(`${BASE}/invitations/${id(memberId)}/resend`));
  },

  async revokeInvite(memberId: string): Promise<TeamMember> {
    return unwrapEnvelope<TeamMember>(await api.delete(`${BASE}/invitations/${id(memberId)}`));
  },

  async updateMember(memberId: string, patch: TeamMemberPatch): Promise<TeamMember> {
    return unwrapEnvelope<TeamMember>(await api.patch(`${BASE}/members/${id(memberId)}`, patch));
  },

  async suspend(memberId: string, reason?: string): Promise<TeamMember> {
    return unwrapEnvelope<TeamMember>(
      await api.post(`${BASE}/members/${id(memberId)}/suspend`, reason ? { reason } : {}),
    );
  },

  async reinstate(memberId: string): Promise<TeamMember> {
    return unwrapEnvelope<TeamMember>(await api.post(`${BASE}/members/${id(memberId)}/reinstate`, {}));
  },

  async remove(memberId: string, reason?: string): Promise<TeamMember> {
    return unwrapEnvelope<TeamMember>(
      await api.delete(`${BASE}/members/${id(memberId)}`, reason ? { reason } : {}),
    );
  },

  async activity(params: TeamActivityQuery): Promise<TeamActivityPage> {
    const res = await api.get<Paged<TeamActivityRow>>(BASE + '/activity' + query({ ...params }));
    const rows = Array.isArray(res?.data) ? res.data : [];
    return { rows, meta: pageMeta(res?.meta, rows.length) };
  },
};

/**
 * The invitee's side — `/api/team-invitations/:token/*`. The token is the
 * credential, like a password-reset link: never log it. Unknown, expired,
 * revoked, declined and used tokens all answer `404 TEAM_INVITE_NOT_FOUND`.
 */
export const teamInvitationService = {
  async preview(token: string, lang?: string): Promise<TeamInvitationPreview> {
    return unwrapEnvelope<TeamInvitationPreview>(
      await api.getPublic(`/team-invitations/${id(token)}${query({ lang })}`),
    );
  },

  /**
   * Needs a session of the account holding exactly the invited address. Tried,
   * not assumed: a 401 means "sign in first" and must reach the page rather
   * than sign anyone out.
   */
  async accept(token: string): Promise<TeamInvitationAccepted> {
    return unwrapEnvelope<TeamInvitationAccepted>(
      await api.postTrySession(`/team-invitations/${id(token)}/accept`),
    );
  },

  /** No session. Answers a ticket to redeem like a `choose_workspace` sign-in. */
  async register(token: string, input: TeamInvitationRegisterInput): Promise<TeamInvitationRegistered> {
    return unwrapEnvelope<TeamInvitationRegistered>(
      await api.postPublic(`/team-invitations/${id(token)}/register`, input),
    );
  },

  async decline(token: string): Promise<void> {
    await api.postPublic(`/team-invitations/${id(token)}/decline`, {});
  },
};
