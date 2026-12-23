import { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, type To } from 'react-router-dom';

import { Skeleton } from '@/components/ui/skeleton';
import { WorkspaceRow } from '@/components/workspaces/WorkspaceRow';
import { useApiError, useTranslation } from '@/i18n';
import { noticeForError, type SignedOutState } from '@/lib/signed-out-notice';
import { dropTicket, peekTicket, type PendingTicket } from '@/lib/workspace-ticket';
import { useOnboarding } from '@/onboarding/store/onboarding.store';
import { OnboardingSkeleton } from '@/onboarding/OnboardingSkeleton';
import { authService } from '@/services/auth.service';
import type { Workspace } from '@/types/workspace.types';
import { AuthLayout, AuthLink } from './AuthLayout';
import { useFollowOutcome, useOpenHandoff } from './useWorkspaceOutcome';

/**
 * "Where do you want to work?" — the workspace picker.
 *
 * Two ways in, one list:
 *
 *   - **After signing in**, when the person has several vendor workspaces. The
 *     sign-in answer's ticket is held in memory (`workspace-ticket.ts`); a
 *     choice redeems it. The ticket is spent by the attempt, so ANY refusal goes
 *     back to sign-in — with the reason on screen when there is one.
 *   - **From the header** ("Switch workspace" on a phone), with a live session:
 *     the list comes from `GET /me/workspaces?app=vendor` and a choice switches.
 *
 * A workspace that cannot be opened is listed greyed out with its reason —
 * "This business is unavailable right now" when its owner is suspended (O-26).
 * The others stay open: one locked business never locks the rest.
 */
export function WorkspacePicker() {
  // Read once: the ticket must not change under the screen while it is open.
  const ticket = useMemo(() => peekTicket(), []);
  return ticket ? <TicketPicker ticket={ticket} /> : <SessionPicker />;
}

/** Where sign-in was asked to return to (a notification link), carried through the picker. */
function fromOf(state: unknown): To | undefined {
  return (state as { from?: To } | null)?.from ?? undefined;
}

function TicketPicker({ ticket }: { ticket: PendingTicket }) {
  const { t } = useTranslation();
  const apiError = useApiError();
  const navigate = useNavigate();
  const location = useLocation();
  const follow = useFollowOutcome();
  const { chooseWorkspace } = useOnboarding();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function choose(workspace: Workspace) {
    // Run out while the person was reading: going back is all a dead ticket allows.
    if (!peekTicket()) {
      dropTicket();
      apiError.toast(null, { fallbackKey: 'auth.workspaces.ticketExpired' });
      navigate('/login', { replace: true });
      return;
    }
    setBusyId(workspace.id);
    dropTicket();
    try {
      follow(await chooseWorkspace(ticket.ticket, workspace.id), fromOf(location.state));
    } catch (err) {
      // Spent either way. Back to sign-in, saying why when the reason is one
      // the sign-in screen knows (a suspended business, a paused seat …).
      const notice = noticeForError(err);
      if (!notice) apiError.toast(err, { fallbackKey: 'auth.workspaces.chooseFailed' });
      const state: SignedOutState | undefined = notice ? { notice } : undefined;
      navigate('/login', { replace: true, state });
    }
  }

  return (
    <AuthLayout
      title={t('auth.workspaces.title')}
      subtitle={t('auth.workspaces.subtitle')}
      footer={<AuthLink to="/login">{t('auth.workspaces.otherAccount')}</AuthLink>}
    >
      <WorkspaceList workspaces={ticket.workspaces} busyId={busyId} onSelect={choose} />
    </AuthLayout>
  );
}

function SessionPicker() {
  const { t } = useTranslation();
  const apiError = useApiError();
  const navigate = useNavigate();
  const openHandoff = useOpenHandoff();
  const { session, isInitializing, initialize, switchWorkspace } = useOnboarding();
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // This route sits outside the dashboard guard, so it boots the session itself.
  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    authService.listWorkspaces().then(
      (list) => !cancelled && setWorkspaces(list.workspaces),
      (err) => {
        if (cancelled) return;
        apiError.toast(err, { fallbackKey: 'auth.workspaces.loadFailed' });
        setWorkspaces([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [session, apiError]);

  if (isInitializing) return <OnboardingSkeleton />;
  // Nothing to switch from — and no ticket either (a reload drops it).
  if (!session) return <Navigate to="/login" replace />;

  async function choose(workspace: Workspace) {
    if (workspace.current) {
      navigate('/dashboard', { replace: true });
      return;
    }
    setBusyId(workspace.id);
    try {
      const outcome = await switchWorkspace(workspace.id);
      // A new session restarts the app by itself; a handoff opens the other app.
      if (outcome.kind === 'handoff') {
        openHandoff(outcome.handoff);
        setBusyId(null);
      }
    } catch (err) {
      // A refusal that ends the session (a suspended business, a removed seat)
      // has already sent the person to sign-in with the reason; anything else
      // leaves them here, on the list, with the error.
      apiError.toast(err, { fallbackKey: 'auth.workspaces.switchFailed' });
      setBusyId(null);
    }
  }

  return (
    <AuthLayout
      title={t('auth.workspaces.switchTitle')}
      subtitle={t('auth.workspaces.switchSubtitle')}
      footer={<AuthLink to="/dashboard">{t('auth.workspaces.backToDashboard')}</AuthLink>}
    >
      {workspaces === null ? (
        <div className="space-y-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-[60px] rounded-xl" />
          ))}
        </div>
      ) : (
        <WorkspaceList workspaces={workspaces} busyId={busyId} onSelect={choose} />
      )}
    </AuthLayout>
  );
}

function WorkspaceList({
  workspaces,
  busyId,
  onSelect,
}: {
  workspaces: Workspace[];
  busyId: string | null;
  onSelect: (workspace: Workspace) => void;
}) {
  const { t } = useTranslation();
  if (workspaces.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{t('auth.workspaces.empty')}</p>;
  }
  return (
    <div className="-mx-2 space-y-1">
      {workspaces.map((workspace) => (
        <WorkspaceRow
          key={workspace.id}
          workspace={workspace}
          busy={busyId === workspace.id}
          disabled={busyId !== null && busyId !== workspace.id}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
