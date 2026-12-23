import { create } from 'zustand';

/**
 * A team member's own language for the shop they are working in.
 *
 * A staff session's `role_entity` is the business, so its `preferred_language`
 * is the OWNER's. The member's own choice lives on their seat
 * (`personal.language` in `GET /me/team-memberships`, saved with
 * `PATCH /me/team-settings`), and `null` there means "the shop's language".
 *
 * `SessionLocaleSync` fills this once per seat and reads it before the profile
 * language; the staff Profile tab writes it the moment a new value is saved, so
 * the dashboard switches without a reload.
 */
interface SeatLanguageState {
  /** The seat this answer is for (`TeamContext.workspaceId`); `null` = not loaded. */
  workspaceId: string | null;
  /** The seat's own language, or `null` for "same as the shop". */
  language: string | null;
  set: (workspaceId: string, language: string | null) => void;
}

export const useSeatLanguage = create<SeatLanguageState>((set) => ({
  workspaceId: null,
  language: null,
  set: (workspaceId, language) => set({ workspaceId, language }),
}));
