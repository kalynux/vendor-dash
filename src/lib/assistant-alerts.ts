import { useEffect, useSyncExternalStore } from 'react';

import { assistantAlertsService } from '@/services/assistant-alerts.service';
import { subscribeNetworkRestored } from '@/platform/network';
import { useTeamContext, isOwnerOnlyForbidden } from '@/team/team-context';

/**
 * The assistant alerts' shared state outside the page: the menu badge
 * (`openCount`) and a "something changed" counter the open page listens to.
 *
 * Owner only (api-doc/n8n/vendor-tools/README.md § 3). The badge never asks
 * until the team context has said this session is the owner, and a server
 * refusal (`details.required: "owner"`) stops it for the rest of the session,
 * so a team member's menu never polls a route that will only say no.
 *
 * Refreshed when the first badge mounts, on tab focus, on reconnect, every two
 * minutes while visible, and on an alert push (`noteAssistantAlertPush`).
 */

export const ASSISTANT_ALERTS_PATH = '/dashboard/assistant';

/** The screen for one alert: the list, with that alert opened. */
export function assistantAlertRoute(id?: string | null): string {
  return id ? `${ASSISTANT_ALERTS_PATH}?view=${encodeURIComponent(id)}` : ASSISTANT_ALERTS_PATH;
}

/** The push's `aggregateType` and `data.type` for an alert. */
export const ASSISTANT_ALERT_AGGREGATE = 'assistant_alert';
export const ASSISTANT_ALERT_PUSH_TYPE = 'assistant.alert';

export function isAssistantAlertPush(payload: { type?: unknown; aggregateType?: unknown } | null | undefined): boolean {
  return payload?.aggregateType === ASSISTANT_ALERT_AGGREGATE || payload?.type === ASSISTANT_ALERT_PUSH_TYPE;
}

const POLL_MS = 2 * 60 * 1000;

interface Snapshot {
  openCount: number;
  /** Bumped on every push and every change made on the page. */
  revision: number;
  /** The server refused this session (not the owner). Stops all asking. */
  forbidden: boolean;
}

let snapshot: Snapshot = { openCount: 0, revision: 0, forbidden: false };
let inFlight: Promise<void> | null = null;
let requestId = 0;
const listeners = new Set<() => void>();

function set(next: Partial<Snapshot>): void {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((l) => l());
}

export function refreshAssistantAlertsCount(): Promise<void> {
  if (snapshot.forbidden) return Promise.resolve();
  if (inFlight) return inFlight;
  const id = ++requestId;
  inFlight = assistantAlertsService
    .list('open', 1)
    .then((res) => {
      if (id !== requestId) return;
      const next = res.openCount ?? 0;
      if (next !== snapshot.openCount) set({ openCount: next });
    })
    .catch((err) => {
      if (id !== requestId) return;
      if (isOwnerOnlyForbidden(err)) set({ forbidden: true, openCount: 0 });
      // Anything else: keep the last known value until the next refresh.
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** The page loaded a list: its `openCount` is the freshest there is. */
export function setAssistantAlertsCount(openCount: number): void {
  if (openCount !== snapshot.openCount) set({ openCount });
}

/** The server refused the page too. */
export function markAssistantAlertsForbidden(): void {
  if (!snapshot.forbidden) set({ forbidden: true, openCount: 0 });
}

/** An alert push arrived while the app was open: refresh the badge and any open list. */
export function noteAssistantAlertPush(): void {
  set({ revision: snapshot.revision + 1 });
  void refreshAssistantAlertsCount();
}

/** Forget everything on sign-out, so the next person never sees it. */
export function resetAssistantAlerts(): void {
  requestId++;
  snapshot = { openCount: 0, revision: 0, forbidden: false };
  listeners.forEach((l) => l());
}

let stopAutoRefresh: (() => void) | null = null;
let mounted = 0;

function startAutoRefresh(): () => void {
  const onVisible = () => {
    if (document.visibilityState === 'visible') void refreshAssistantAlertsCount();
  };
  window.addEventListener('focus', onVisible);
  document.addEventListener('visibilitychange', onVisible);
  const unsubscribeNetwork = subscribeNetworkRestored(onVisible);
  const timer = setInterval(onVisible, POLL_MS);
  void refreshAssistantAlertsCount();
  return () => {
    window.removeEventListener('focus', onVisible);
    document.removeEventListener('visibilitychange', onVisible);
    unsubscribeNetwork();
    clearInterval(timer);
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function useSnapshot(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot);
}

/**
 * Whether this session may see the alerts: the owner, once the team context
 * has answered, and not refused by the server since.
 */
export function useAssistantAlertsAllowed(): boolean {
  const { ready, isOwner } = useTeamContext();
  const { forbidden } = useSnapshot();
  return ready && isOwner && !forbidden;
}

/**
 * Whether the menus list the alerts. Unlike `useAssistantAlertsAllowed` this
 * does not wait for the team context: an owner never sees the item pop in,
 * and a team member's menu drops it as soon as the context says so — the same
 * rule as the media library's item.
 */
export function useAssistantAlertsInMenu(): boolean {
  const { isOwner } = useTeamContext();
  const { forbidden } = useSnapshot();
  return isOwner && !forbidden;
}

/** Open alerts, for a badge. 0 — and no request at all — for a team member. */
export function useAssistantAlertsCount(): number {
  const allowed = useAssistantAlertsAllowed();
  useEffect(() => {
    if (!allowed) return;
    if (!stopAutoRefresh) stopAutoRefresh = startAutoRefresh();
    mounted++;
    return () => {
      mounted--;
      if (mounted === 0 && stopAutoRefresh) {
        stopAutoRefresh();
        stopAutoRefresh = null;
      }
    };
  }, [allowed]);
  const { openCount } = useSnapshot();
  return allowed ? openCount : 0;
}

/** Bumps whenever an alert push arrives; the open page reloads on a change. */
export function useAssistantAlertsRevision(): number {
  return useSnapshot().revision;
}
