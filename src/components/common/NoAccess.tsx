import { Lock } from 'lucide-react';

import { useTranslation, type TranslationKey } from '@/i18n';

/**
 * "You don't have access" — a screen a team member's roles do not include.
 *
 * Plain on purpose: one icon, one line, one explanation. It replaces the page's
 * content and nothing else, so the menu and the header stay where they were
 * and the person carries on elsewhere. Never a sign-out — the session is fine,
 * this one screen is simply not theirs.
 */
export function NoAccess({
  title = 'errors.codes.AUTH_TEAM_PERMISSION_FORBIDDEN',
  body,
}: {
  title?: TranslationKey;
  body?: TranslationKey;
}) {
  const { t } = useTranslation();
  return (
    <div role="status" className="mx-auto flex max-w-sm flex-col items-center gap-3 px-4 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted">
        <Lock className="size-5 text-muted-foreground" />
      </span>
      <h1 className="text-lg font-semibold">{t(title)}</h1>
      {body && <p className="text-sm text-muted-foreground">{t(body)}</p>}
    </div>
  );
}
