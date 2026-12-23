/**
 * Vendor Tools assistant alerts (api-doc/n8n/vendor-tools/README.md § 3).
 *
 * The WhatsApp assistant watches the owner's groups and sometimes needs them to
 * act: approve a draft answer, remove a member, accept a join request, refill
 * credit. `title`, `body`, `draft` and the button labels arrive ALREADY in the
 * vendor's language — written by Vendor Tools, never translated here.
 */

export type AssistantAlertKind = 'attention' | 'draft' | 'remove' | 'join' | 'unpaid' | 'low_credit';

export type AssistantAlertUrgency = 'urgent' | 'normal';

/** `open` waits for an answer; `answered` was answered here; `closed` is over without one. */
export type AssistantAlertStatus = 'open' | 'answered' | 'closed';

export interface AssistantAlertButton {
  /** `[a-z_]` only. `edit` is the one button whose answer carries the vendor's own words. */
  id: string;
  label: string;
  /** An https page the app opens instead of sending the tap back (e.g. "Refill"). */
  link: string | null;
}

export interface AssistantAlert {
  id: string;
  kind: AssistantAlertKind;
  urgency: AssistantAlertUrgency;
  title: string;
  body: string;
  buttons: AssistantAlertButton[];
  /** The assistant's proposed answer on a `draft` alert; "Edit" opens pre-filled with it. */
  draft: string | null;
  /** The WhatsApp group it is about. */
  group: string | null;
  shop: string | null;
  status: AssistantAlertStatus;
  answer: { button: string; text: string | null; at: string } | null;
  /** Why it closed without an answer here: `already` | `expired` | `alert_unknown` | `done`. */
  closedReason: string | null;
  isRead: boolean;
  createdAt: string;
  /** Deleted by the server 48 hours after it arrived, answered or not. */
  expiresAt: string;
}

export interface AssistantAlertList {
  alerts: AssistantAlert[];
  /** Open alerts, whatever `status` the list asked for. Drives the menu badge. */
  openCount: number;
}

/** The button whose answer carries text (1 to 700 characters). */
export const ASSISTANT_TEXT_BUTTON = 'edit';
export const ASSISTANT_ANSWER_TEXT_MAX = 700;
