import type { FileRef } from './file.types';

/**
 * The person's own seats on other people's teams (api-doc/auth/workspaces.md
 * § The staff member's own seats). Personal routes: any session of the person.
 */

/** The settings that belong to one seat, not to the shop. `null` = the shop's. */
export interface TeamSeatSettings {
  /** Also send the shop's chosen alerts to the person's own WhatsApp / Telegram / email. */
  notificationOptIn: boolean;
  language: string | null;
  timezone: string | null;
}

/** One row of `GET /api/me/team-memberships` — active or suspended seats only. */
export interface TeamMembership {
  /** The seat (member) id — what `…/:id/leave` takes. */
  id: string;
  /** `team:<memberId>` — compare with `TeamContext.workspaceId` to find the current seat. */
  workspaceId: string;
  businessType: 'vendor' | 'agency' | string;
  businessId: string;
  businessName: string;
  logo: FileRef | null;
  status: 'active' | 'suspended';
  /** The roles the person holds there, in their language. */
  roleLabels: string[];
  joinedAt: string;
  personal: TeamSeatSettings;
}
