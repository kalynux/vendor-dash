import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

import { AppLogo } from '@/components/layout/AppLogo';
import { useApiError, useTranslation } from '@/i18n';
import { HANDOFF_PATH, noticeForError, type SignedOutState } from '@/lib/signed-out-notice';
import { useOnboarding } from '@/onboarding/store/onboarding.store';
import { useFollowOutcome } from './useWorkspaceOutcome';

/**
 * `/auth/handoff?code=…` — another app sending a person here.
 *
 * The storefront (where the web build signs in) and the agency dashboard hand a
 * person over with a 60-second, single-use code. The code is read once and the
 * URL replaced straight away, so it never stays in the browser's history; then
 * it is redeemed for a session here and the person continues into it.
 *
 * An unknown, used or expired code (`401 AUTH_HANDOFF_CODE_INVALID`) goes to the
 * sign-in page. So does any other refusal, with its reason on screen when it is
 * one the sign-in page knows (a suspended shop or business, a paused seat).
 */
export function Handoff() {
  const { t } = useTranslation();
  const apiError = useApiError();
  const navigate = useNavigate();
  const follow = useFollowOutcome();
  const { redeemHandoff } = useOnboarding();
  // Strict mode runs effects twice in development; a code works once.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const code = new URLSearchParams(window.location.search).get('code');
    // Out of the address bar and the history before anything else happens.
    navigate(HANDOFF_PATH, { replace: true });
    if (!code) {
      navigate('/login', { replace: true });
      return;
    }

    redeemHandoff(code).then(follow, (err: unknown) => {
      // A known reason is shown on the sign-in page itself; anything else
      // (`AUTH_HANDOFF_CODE_INVALID` included — "that link has expired") as a toast.
      const notice = noticeForError(err);
      if (!notice) apiError.toast(err, { fallbackKey: 'auth.handoff.failed' });
      const state: SignedOutState | undefined = notice ? { notice } : undefined;
      navigate('/login', { replace: true, state });
    });
  }, [apiError, follow, navigate, redeemHandoff]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <AppLogo alt="" className="size-14" />
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {t('auth.handoff.opening')}
      </p>
    </div>
  );
}
