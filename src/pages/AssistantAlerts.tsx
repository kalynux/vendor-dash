import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { BotMessageSquare, ExternalLink, Users } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { MobilePageHeader } from '@/components/layout/MobilePageHeader';
import { RefreshButton } from '@/components/common/RefreshButton';
import { NoAccess } from '@/components/common/NoAccess';
import { ResponsiveModal } from '@/components/services/ResponsiveModal';
import { useIsMobile } from '@/hooks/use-mobile';
import { useApiError, useFormatters, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { notificationTimeAgo } from '@/lib/notifications.utils';
import {
  markAssistantAlertsForbidden,
  setAssistantAlertsCount,
  useAssistantAlertsAllowed,
  useAssistantAlertsRevision,
} from '@/lib/assistant-alerts';
import { openExternal } from '@/platform/browser';
import { ApiError } from '@/types/api';
import { assistantAlertsService } from '@/services/assistant-alerts.service';
import { useTeamContext, isOwnerOnlyForbidden } from '@/team/team-context';
import {
  ASSISTANT_ANSWER_TEXT_MAX,
  ASSISTANT_TEXT_BUTTON,
  type AssistantAlert,
  type AssistantAlertButton,
} from '@/types/assistant-alerts.types';

/**
 * The WhatsApp assistant's alerts (Vendor Tools, api-doc/n8n/vendor-tools/README.md § 3).
 *
 * The assistant watches the owner's groups and sometimes needs them: approve a
 * reply, remove a member, accept a join request, refill credit. Each alert's
 * words and button labels come from Vendor Tools in the vendor's language — we
 * show them as they are and translate only our own frame around them.
 *
 * OWNER ONLY. A team member is sent home (they never get the push either); if
 * the server still refuses — the team context failed to load, say — the page
 * says "Only the owner can see these alerts" and the badge stops asking.
 *
 * One list, waiting alerts first. The server deletes every alert 48 hours
 * after it arrives, so there is never much here and no filter is needed.
 */
export function AssistantAlerts() {
  const { ready, isOwner } = useTeamContext();
  const allowed = useAssistantAlertsAllowed();

  if (ready && !isOwner) return <Navigate to="/dashboard" replace />;
  if (!ready) return <AlertListSkeleton />;
  if (!allowed) return <NoAccess title="errors.contexts.assistantAlerts.AUTH_TEAM_PERMISSION_FORBIDDEN" />;
  return <AssistantAlertsScreen />;
}

function AssistantAlertsScreen() {
  const { t } = useTranslation();
  const apiError = useApiError();
  const isMobile = useIsMobile();
  const revision = useAssistantAlertsRevision();
  const [searchParams, setSearchParams] = useSearchParams();

  const [alerts, setAlerts] = useState<AssistantAlert[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const fetchList = useCallback(
    () =>
      assistantAlertsService.list('all', 50).then(
        (res) => {
          setAlerts(res.alerts);
          setAssistantAlertsCount(res.openCount);
          setLoadFailed(false);
        },
        (err) => {
          if (isOwnerOnlyForbidden(err)) markAssistantAlertsForbidden();
          else setLoadFailed(true);
        },
      ),
    [],
  );

  // First load, and again whenever an alert push arrives.
  useEffect(() => {
    void fetchList();
  }, [fetchList, revision]);

  // `?view=<id>` from a push or a link opens that alert. Picked up while
  // rendering (not in an effect), so a "View" tap while this page is already
  // open works too; the effect below then drops the parameter so a refresh
  // does not reopen it.
  const viewId = searchParams.get('view');
  const [seenViewId, setSeenViewId] = useState<string | null>(null);
  if (viewId !== seenViewId) {
    setSeenViewId(viewId);
    if (viewId) setOpenId(viewId);
  }
  useEffect(() => {
    if (!viewId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('view');
    setSearchParams(next, { replace: true });
  }, [viewId, searchParams, setSearchParams]);

  /** Put one alert back into the list as the server now has it. */
  const replace = useCallback((alert: AssistantAlert) => {
    setAlerts((list) => list?.map((a) => (a.id === alert.id ? alert : a)) ?? list);
  }, []);

  const drop = useCallback((id: string) => {
    setAlerts((list) => list?.filter((a) => a.id !== id) ?? list);
  }, []);

  const waiting = alerts?.filter((a) => a.status === 'open') ?? [];
  const earlier = alerts?.filter((a) => a.status !== 'open') ?? [];

  const refresh = () => fetchList();

  let content;
  if (alerts === null && !loadFailed) {
    content = <AlertRowsSkeleton />;
  } else if (alerts === null) {
    content = (
      <div className="py-12 text-center">
        <p className="text-sm text-muted-foreground">{t('assistantAlerts.loadFailed')}</p>
        <Button variant="outline" className="mt-4" onClick={refresh}>
          {t('common.actions.retry')}
        </Button>
      </div>
    );
  } else if (alerts.length === 0) {
    content = (
      <div className="py-12 text-center px-6">
        <BotMessageSquare className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
        <p className="font-medium">{t('assistantAlerts.empty.title')}</p>
        <p className="text-sm text-muted-foreground mt-1">{t('assistantAlerts.empty.body')}</p>
      </div>
    );
  } else {
    content = (
      <div className="space-y-6">
        <AlertGroup
          heading={t('assistantAlerts.groups.waiting')}
          empty={t('assistantAlerts.groups.nothingWaiting')}
          alerts={waiting}
          onOpen={setOpenId}
        />
        {earlier.length > 0 && (
          <AlertGroup heading={t('assistantAlerts.groups.earlier')} alerts={earlier} onOpen={setOpenId} />
        )}
      </div>
    );
  }

  return (
    <div className={cn('animate-fade-in', isMobile ? '-mx-6 -mt-6' : 'space-y-6')}>
      {isMobile ? (
        <MobilePageHeader
          title={t('assistantAlerts.title')}
          description={t('assistantAlerts.subtitle')}
          onRefresh={refresh}
        />
      ) : (
        <div className="flex items-center gap-3">
          <RefreshButton onRefresh={refresh} />
          <div>
            <h1 className="text-2xl font-bold">{t('assistantAlerts.title')}</h1>
            <p className="text-muted-foreground">{t('assistantAlerts.subtitle')}</p>
          </div>
        </div>
      )}

      <div className={cn(isMobile && 'px-4 pt-3 pb-28')}>{content}</div>

      <AlertDetail
        id={openId}
        known={alerts?.find((a) => a.id === openId) ?? null}
        onClose={() => setOpenId(null)}
        onRead={replace}
        onChanged={(alert) => {
          replace(alert);
          void fetchList();
        }}
        onGone={(id) => {
          drop(id);
          setOpenId(null);
          void fetchList();
        }}
        onForbidden={markAssistantAlertsForbidden}
        apiError={apiError}
      />
    </div>
  );
}

// ─── The list ────────────────────────────────────────────────────────────────

function AlertGroup({
  heading,
  empty,
  alerts,
  onOpen,
}: {
  heading: string;
  empty?: string;
  alerts: AssistantAlert[];
  onOpen: (id: string) => void;
}) {
  return (
    <section>
      <h2 className="text-sm font-medium text-muted-foreground mb-2 px-1">{heading}</h2>
      {alerts.length === 0 ? (
        <p className="text-sm text-muted-foreground px-1">{empty}</p>
      ) : (
        <Card>
          <CardContent className="p-0 divide-y">
            {alerts.map((alert) => (
              <AlertRow key={alert.id} alert={alert} onOpen={() => onOpen(alert.id)} />
            ))}
          </CardContent>
        </Card>
      )}
    </section>
  );
}

function AlertRow({ alert, onOpen }: { alert: AssistantAlert; onOpen: () => void }) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const open = alert.status === 'open';
  const unread = open && !alert.isRead;

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-muted/50',
        unread && 'bg-primary/5',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'mt-1.5 size-2 shrink-0 rounded-full',
          !open ? 'bg-transparent' : alert.urgency === 'urgent' ? 'bg-destructive' : 'bg-primary',
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className={cn('font-medium', unread && 'text-primary', !open && 'text-muted-foreground')}>
            {alert.title}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {notificationTimeAgo(alert.createdAt, t, (iso) => fmt.date(iso))}
          </span>
        </span>
        <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">{alert.body}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {alert.urgency === 'urgent' && open && (
            <span className="font-medium text-destructive">{t('assistantAlerts.urgent')}</span>
          )}
          {alert.group && (
            <span className="inline-flex items-center gap-1">
              <Users className="size-3" />
              {alert.group}
            </span>
          )}
          {!open && <span>{statusLine(alert, t)}</span>}
        </span>
      </span>
    </button>
  );
}

/** "You answered: Send" / "Over". The button label is Vendor Tools' own. */
function statusLine(alert: AssistantAlert, t: ReturnType<typeof useTranslation>['t']): string {
  if (alert.status === 'answered' && alert.answer) {
    const label = alert.buttons.find((b) => b.id === alert.answer!.button)?.label ?? alert.answer.button;
    return t('assistantAlerts.status.answered', { button: label });
  }
  return t('assistantAlerts.status.closed');
}

// ─── One alert ───────────────────────────────────────────────────────────────

type Mode = { kind: 'view' } | { kind: 'edit'; text: string; error: string | null };

function AlertDetail({
  id,
  known,
  onClose,
  onRead,
  onChanged,
  onGone,
  onForbidden,
  apiError,
}: {
  id: string | null;
  /** The list's copy, shown at once while the fresh one loads. */
  known: AssistantAlert | null;
  onClose: () => void;
  /** Opened (and so marked read): update that row only. */
  onRead: (alert: AssistantAlert) => void;
  /** Answered or closed: update the row and reload the list and badge. */
  onChanged: (alert: AssistantAlert) => void;
  onGone: (id: string) => void;
  onForbidden: () => void;
  apiError: ReturnType<typeof useApiError>;
}) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const [alert, setAlert] = useState<AssistantAlert | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const [busy, setBusy] = useState<string | null>(null);
  /** Set after `422 ASSISTANT_ALERT_NO_CREDIT`; `refillUrl` is where to top up, when the server sent one. */
  const [noCredit, setNoCredit] = useState<{ refillUrl: string | null } | null>(null);

  // Latest callbacks without re-running the fetch on every parent render.
  const handlers = useRef({ onRead, onGone, onForbidden });
  handlers.current = { onRead, onGone, onForbidden };

  // Opening an alert reads it fresh, which is also what marks it read.
  useEffect(() => {
    setMode({ kind: 'view' });
    setNoCredit(null);
    setBusy(null);
    if (!id) {
      setAlert(null);
      return;
    }
    setAlert(known);
    let cancelled = false;
    assistantAlertsService.get(id).then(
      (fresh) => {
        if (cancelled) return;
        setAlert(fresh);
        handlers.current.onRead(fresh);
      },
      (err) => {
        if (cancelled) return;
        if (isOwnerOnlyForbidden(err)) return handlers.current.onForbidden();
        if (codeOf(err) === 'ASSISTANT_ALERT_NOT_FOUND') {
          toast.error(t('assistantAlerts.gone'));
          return handlers.current.onGone(id);
        }
        apiError.toast(err, { fallbackKey: 'assistantAlerts.loadFailed' });
      },
    );
    return () => {
      cancelled = true;
    };
    // `known` is only the first paint; refetching on its every change would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const send = async (button: AssistantAlertButton, text?: string) => {
    if (!alert) return;
    setBusy(button.id);
    setNoCredit(null);
    try {
      const answered = await assistantAlertsService.answer(alert.id, button.id, text);
      setAlert(answered);
      setMode({ kind: 'view' });
      toast.success(t('assistantAlerts.sent'));
      onChanged(answered);
    } catch (err) {
      const code = codeOf(err);
      if (isOwnerOnlyForbidden(err)) {
        onForbidden();
      } else if (code === 'ASSISTANT_ALERT_CLOSED') {
        // Answered elsewhere, or over. Show it as the server now has it.
        toast(t('errors.codes.ASSISTANT_ALERT_CLOSED'));
        setMode({ kind: 'view' });
        assistantAlertsService.get(alert.id).then(
          (fresh) => {
            setAlert(fresh);
            onChanged(fresh);
          },
          () => onGone(alert.id),
        );
      } else if (code === 'ASSISTANT_ALERT_NOT_FOUND') {
        toast.error(t('assistantAlerts.gone'));
        onGone(alert.id);
      } else if (code === 'ASSISTANT_ALERT_NO_CREDIT') {
        setNoCredit({ refillUrl: refillUrlOf(err) });
      } else if (code === 'ASSISTANT_ALERT_BAD_TEXT' && mode.kind === 'edit') {
        setMode({ ...mode, error: t('errors.codes.ASSISTANT_ALERT_BAD_TEXT') });
      } else {
        apiError.toast(err, { fallbackKey: 'assistantAlerts.sendFailed' });
      }
    } finally {
      setBusy(null);
    }
  };

  const tap = (button: AssistantAlertButton) => {
    if (button.link) {
      void openExternal(button.link);
      return;
    }
    if (button.id === ASSISTANT_TEXT_BUTTON) {
      setMode({ kind: 'edit', text: alert?.draft ?? '', error: null });
      return;
    }
    void send(button);
  };

  const submitEdit = () => {
    if (mode.kind !== 'edit') return;
    const text = mode.text.trim();
    if (!text || text.length > ASSISTANT_ANSWER_TEXT_MAX) {
      setMode({ ...mode, error: t('errors.codes.ASSISTANT_ALERT_BAD_TEXT') });
      return;
    }
    const editButton = alert?.buttons.find((b) => b.id === ASSISTANT_TEXT_BUTTON);
    if (editButton) void send(editButton, text);
  };

  const open = alert?.status === 'open';
  const linkButtons = alert?.buttons.filter((b) => b.link) ?? [];

  let footer: React.ReactNode = undefined;
  if (alert && open && mode.kind === 'edit') {
    footer = (
      <>
        <Button variant="outline" onClick={() => setMode({ kind: 'view' })} disabled={busy !== null}>
          {t('common.actions.back')}
        </Button>
        <Button onClick={submitEdit} disabled={busy !== null}>
          {busy ? t('assistantAlerts.sending') : t('assistantAlerts.sendEdited')}
        </Button>
      </>
    );
  } else if (alert && open && alert.buttons.length > 0) {
    footer = (
      <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
        {alert.buttons.map((button, i) => (
          <Button
            key={button.id}
            // The first button is the assistant's suggestion; the others are the alternatives.
            variant={i === 0 ? 'default' : 'outline'}
            onClick={() => tap(button)}
            disabled={busy !== null}
            className="w-full sm:w-auto"
          >
            {button.link && <ExternalLink className="size-4" />}
            {busy === button.id ? t('assistantAlerts.sending') : button.label}
          </Button>
        ))}
      </div>
    );
  }

  return (
    <ResponsiveModal
      open={id !== null}
      onOpenChange={(next) => !next && onClose()}
      title={alert?.title ?? t('assistantAlerts.title')}
      description={alert?.group ? t('assistantAlerts.inGroup', { group: alert.group }) : undefined}
      footer={footer}
      mobileClassName="h-auto max-h-[92dvh]"
      disableClose={busy !== null}
    >
      {!alert ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ) : mode.kind === 'edit' ? (
        <div className="space-y-2">
          <label htmlFor="assistant-reply" className="text-sm font-medium">
            {t('assistantAlerts.editLabel')}
          </label>
          <Textarea
            id="assistant-reply"
            autoFocus
            rows={5}
            value={mode.text}
            maxLength={ASSISTANT_ANSWER_TEXT_MAX}
            onChange={(e) => setMode({ kind: 'edit', text: e.target.value, error: null })}
            aria-invalid={mode.error ? true : undefined}
          />
          <div className="flex justify-between gap-2 text-xs">
            <span className="text-destructive">{mode.error}</span>
            <span className="text-muted-foreground tabular-nums">
              {mode.text.length}/{ASSISTANT_ANSWER_TEXT_MAX}
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="whitespace-pre-line text-sm">{alert.body}</p>

          {alert.draft && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">{t('assistantAlerts.draftLabel')}</p>
              <p className="whitespace-pre-line rounded-lg bg-muted px-3 py-2 text-sm">{alert.draft}</p>
            </div>
          )}

          {alert.status !== 'open' && (
            <div className="text-sm text-muted-foreground">
              <p>{statusLine(alert, t)}</p>
              {alert.answer?.text && (
                <p className="mt-1 whitespace-pre-line rounded-lg bg-muted px-3 py-2 text-foreground">
                  {alert.answer.text}
                </p>
              )}
            </div>
          )}

          {noCredit && (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">
              <p>{t('errors.codes.ASSISTANT_ALERT_NO_CREDIT')}</p>
              {/* The top-up page the server named (since 2026-12-24); else the alert's own links, as before. */}
              {noCredit.refillUrl ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2 h-10 gap-2"
                  onClick={() => void openExternal(noCredit.refillUrl!)}
                >
                  <ExternalLink className="size-4" />
                  {t('assistantAlerts.topUp')}
                </Button>
              ) : linkButtons.map((b) => (
                <Button key={b.id} variant="link" className="h-auto p-0 mt-1 gap-1" onClick={() => void openExternal(b.link!)}>
                  {b.label}
                  <ExternalLink className="size-3" />
                </Button>
              ))}
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            {[alert.shop, t('assistantAlerts.removedOn', { date: fmt.date(alert.expiresAt) })]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      )}
    </ResponsiveModal>
  );
}

function codeOf(err: unknown): string | undefined {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * `details.refillUrl` of an out-of-credit answer: the vendor's Vendor Tools page,
 * where they top up. The server relays only an https address; anything else
 * (or an older server that sends none) is `null`, and no "Top up" is shown.
 */
function refillUrlOf(err: unknown): string | null {
  const url = err instanceof ApiError ? err.detailsObject?.refillUrl : undefined;
  return typeof url === 'string' && /^https:\/\//i.test(url) ? url : null;
}

// ─── Loading ─────────────────────────────────────────────────────────────────

function AlertRowsSkeleton() {
  return (
    <Card>
      <CardContent className="p-0 divide-y">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2 p-4">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function AlertListSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in">
      <Skeleton className="h-8 w-48" />
      <AlertRowsSkeleton />
    </div>
  );
}
