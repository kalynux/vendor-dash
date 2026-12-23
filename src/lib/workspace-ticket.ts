import type { Workspace } from '@/types/workspace.types';

/**
 * The `choose_workspace` ticket, between the sign-in screen and the picker.
 *
 * Held in memory on purpose — not router state, which the browser writes into
 * the session history, and not storage. The ticket is a credential (5 minutes,
 * one use); a reload drops it, and the picker then asks the person to sign in
 * again, which is what an expired ticket would have needed anyway.
 */
export interface PendingTicket {
  ticket: string;
  expiresAt: number;
  workspaces: Workspace[];
}

let pending: PendingTicket | null = null;

export function holdTicket(next: PendingTicket): void {
  pending = next;
}

/** The held ticket, or `null` when there is none or it has run out. */
export function peekTicket(): PendingTicket | null {
  if (pending && Date.now() >= pending.expiresAt) pending = null;
  return pending;
}

/** Forget the ticket — it is spent by any attempt, whatever the answer. */
export function dropTicket(): void {
  pending = null;
}
