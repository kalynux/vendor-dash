import { api, unwrapEnvelope } from './api';
import type { AssistantAlert, AssistantAlertList } from '@/types/assistant-alerts.types';

/**
 * `/api/vendor/assistant/alerts*` — owner only. A team member's session is
 * refused with `403 AUTH_TEAM_PERMISSION_FORBIDDEN`, `details.required: "owner"`;
 * that is a "not for you" answer, never a sign-out (`isOwnerOnlyForbidden`).
 *
 * `api` returns the `{ success, data }` envelope as it came; unwrapped here.
 */
const BASE = '/vendor/assistant/alerts';

export const assistantAlertsService = {
  /** Newest first. `openCount` counts open alerts whatever `status` asked for. */
  async list(status: 'open' | 'all' = 'all', limit = 50): Promise<AssistantAlertList> {
    const res = unwrapEnvelope<Partial<AssistantAlertList>>(await api.get(`${BASE}?status=${status}&limit=${limit}`));
    return { alerts: Array.isArray(res?.alerts) ? res.alerts : [], openCount: Number(res?.openCount) || 0 };
  },

  /** One alert. Opening it marks it read. */
  async get(id: string): Promise<AssistantAlert> {
    return unwrapEnvelope<AssistantAlert>(await api.get(`${BASE}/${encodeURIComponent(id)}`));
  },

  /**
   * Answer with a tapped button. `text` only for `edit`. Returns the alert with
   * `status: "answered"`; a 409 `ASSISTANT_ALERT_CLOSED` means it is over.
   */
  async answer(id: string, button: string, text?: string): Promise<AssistantAlert> {
    const body = text === undefined ? { button } : { button, text };
    return unwrapEnvelope<AssistantAlert>(await api.post(`${BASE}/${encodeURIComponent(id)}/answer`, body));
  },
};
