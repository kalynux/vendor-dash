import { api, unwrapEnvelope } from './api';
import type { TeamMembership, TeamSeatSettings } from '@/types/team-seat.types';

/**
 * The person's own team seats (api-doc/auth/workspaces.md § The staff member's
 * own seats). All personal: no permission key, any session of the person.
 *
 * `api` returns the `{ success, data }` envelope as it came; unwrapped here.
 */
export const teamMeService = {
  /** Every active or suspended seat of the person, in any business. */
  async memberships(): Promise<TeamMembership[]> {
    const list = unwrapEnvelope<TeamMembership[]>(await api.get('/me/team-memberships'));
    return Array.isArray(list) ? list : [];
  },

  /**
   * The settings of the seat THIS session acts in — so only from a team
   * workspace (else `403 AUTH_WORKSPACE_UNAVAILABLE`, hint
   * `team_workspace_required`). Send only what changed; `null` = the shop's.
   */
  async updateSettings(patch: Partial<TeamSeatSettings>): Promise<TeamSeatSettings> {
    return unwrapEnvelope<TeamSeatSettings>(await api.patch('/me/team-settings', patch));
  },

  /**
   * End one of the person's seats. Offered from ANOTHER workspace: the seat's
   * own session is refused from its next request.
   */
  async leave(memberId: string): Promise<void> {
    await api.post(`/me/team-memberships/${encodeURIComponent(memberId)}/leave`, {});
  },
};
