import { useCallback } from 'react';
import { useNavigate, type To } from 'react-router-dom';
import { toast } from 'sonner';

import { useTranslation, type TranslationKey } from '@/i18n';
import { WORKSPACES_PATH } from '@/lib/signed-out-notice';
import { holdTicket } from '@/lib/workspace-ticket';
import { openExternal } from '@/platform/browser';
import { isNative } from '@/platform/env';
import type { WorkspaceApp, WorkspaceHandoff, WorkspaceOutcome } from '@/types/workspace.types';

const APP_NAME_KEYS: Record<WorkspaceApp, TranslationKey> = {
  customer: 'auth.workspaces.apps.customer',
  vendor: 'auth.workspaces.apps.vendor',
  agency: 'auth.workspaces.apps.agency',
  agent: 'auth.workspaces.apps.agent',
};

/**
 * Open the app a workspace lives in.
 *
 * In a browser the page is simply replaced — the person chose to go there, and
 * the code in the URL lasts 60 seconds. The phone app opens it in the in-app
 * browser, as it does every other outside link. `url` is `null` when the server
 * has no address for that app: then all there is to say is "open the other app".
 */
export function useOpenHandoff() {
  const { t } = useTranslation();
  return useCallback(
    (handoff: WorkspaceHandoff) => {
      if (!handoff.url) {
        toast.message(t('auth.workspaces.openOtherApp', { app: t(APP_NAME_KEYS[handoff.app]) }));
        return;
      }
      if (isNative) void openExternal(handoff.url);
      else window.location.assign(handoff.url);
    },
    [t],
  );
}

/**
 * Send a sign-in / ticket / handoff outcome where it belongs.
 *
 *   session → onboarding if the shop is unfinished, else back to whatever sent
 *             the person to sign in (a notification link), else the dashboard;
 *   choose  → the picker, with the ticket held in memory;
 *   handoff → the other app.
 */
export function useFollowOutcome() {
  const navigate = useNavigate();
  const openHandoff = useOpenHandoff();
  return useCallback(
    (outcome: WorkspaceOutcome, from?: To) => {
      switch (outcome.kind) {
        case 'session': {
          const step = outcome.session.role_entity?.onboarding_step;
          navigate(step && step > 0 ? '/onboarding' : (from ?? '/dashboard'), { replace: true });
          return;
        }
        case 'choose':
          holdTicket({ ticket: outcome.ticket, expiresAt: outcome.expiresAt, workspaces: outcome.workspaces });
          navigate(WORKSPACES_PATH, { replace: true, state: from ? { from } : undefined });
          return;
        case 'handoff':
          openHandoff(outcome.handoff);
          return;
      }
    },
    [navigate, openHandoff],
  );
}
