import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { WORKSPACES_PATH } from '@/lib/signed-out-notice';
import { useOnboarding } from '@/onboarding/store/onboarding.store';
import { authService } from '@/services/auth.service';
import { useBearerAuth } from '@/platform/env';
import type { TeamContext, Workspace } from '@/types/workspace.types';
import { TeamContextContext, teamContextValue } from './team-context';
import { sessionIsStaff, setStaffSessionFlag } from './staff-session';

/**
 * The workspace this tab started in. Module scope, so it outlives remounts and
 * is reset only by a page load — which is exactly when a tab legitimately moves
 * to another workspace (a switch reloads the app).
 */
let tabWorkspaceId: string | null = null;

/**
 * Loads `GET /me/team-context` and the workspace list for the session, and
 * keeps both until the session changes.
 *
 * Also watches for another tab switching workspace. A browser holds one
 * workspace at a time (the cookies are shared), so after a switch elsewhere
 * this tab's screens belong to the old business while its requests act in the
 * new one. When the tab comes back into view and the session's workspace is
 * not the one it started with, it reloads into the picker, which lists the
 * workspaces with the current one ticked.
 *
 * Failures are quiet: an older server without these routes leaves the app
 * behaving exactly as it did for an owner. A refusal that ends the session
 * (a suspended business, a removed seat) is handled by the API client.
 */
export function TeamContextProvider({ children }: { children: ReactNode }) {
  const { session } = useOnboarding();
  const sessionKey = session ? session.user?._id ?? 'session' : null;
  const [context, setContext] = useState<TeamContext | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null);
  // Answered or failed. A failure (an older server) reads as the owner.
  const [ready, setReady] = useState(false);
  // Known from the session itself — before the context answers.
  const staffHint = sessionIsStaff(session) === true;
  // Set during render, not in an effect: the API layer reads it, and the
  // first save a staff member makes may come before any effect has run.
  setStaffSessionFlag(context ? !context.isOwner : staffHint);

  useEffect(() => {
    setContext(null);
    setWorkspaces(null);
    setReady(false);
    if (!sessionKey) return;

    let cancelled = false;
    authService.getTeamContext().then(
      (ctx) => {
        if (cancelled) return;
        tabWorkspaceId ??= ctx.workspaceId;
        setContext(ctx);
        setReady(true);
      },
      () => !cancelled && setReady(true),
    );
    authService.listWorkspaces().then(
      (list) => !cancelled && setWorkspaces(list.workspaces),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [sessionKey]);

  useEffect(() => {
    // Only a browser shares one session between tabs; the phone app has one.
    if (!sessionKey || useBearerAuth) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !tabWorkspaceId) return;
      authService.getTeamContext().then(
        (ctx) => {
          if (tabWorkspaceId && ctx.workspaceId && ctx.workspaceId !== tabWorkspaceId) {
            window.location.assign(WORKSPACES_PATH);
          }
        },
        () => undefined,
      );
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [sessionKey]);

  // Kept outside the session effect so a screen can ask again (leaving a team
  // from Profile). A failure keeps the list it had: nothing to correct with.
  const refreshWorkspaces = useCallback(() => {
    if (!sessionKey) return;
    authService.listWorkspaces().then(
      (list) => setWorkspaces(list.workspaces),
      () => undefined,
    );
  }, [sessionKey]);

  const value = useMemo(
    () => teamContextValue(context, workspaces, ready, staffHint, refreshWorkspaces),
    [context, workspaces, ready, staffHint, refreshWorkspaces],
  );
  return <TeamContextContext.Provider value={value}>{children}</TeamContextContext.Provider>;
}
