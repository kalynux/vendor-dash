import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useApiError, useTranslation } from '@/i18n';
import { useOnboarding } from '@/onboarding/store/onboarding.store';
import { useOpenHandoff } from '@/pages/auth/useWorkspaceOutcome';
import { useStoreStore } from '@/store';
import { useTeamContext } from '@/team/team-context';
import type { Workspace } from '@/types/workspace.types';
import { workspaceName, workspaceSubtitle } from './workspace-labels';

/**
 * The header switcher: the person's shops, inside the account menu.
 *
 * Renders nothing unless there is more than one — an owner with one shop sees
 * the menu exactly as before. A shop that cannot be opened now is listed,
 * greyed out, with the reason under its name ("This business is unavailable
 * right now" when its owner is suspended, O-26).
 *
 * Choosing another shop restarts the app in it; one living in another app
 * (never listed here, but answered by the server all the same) opens there.
 */
export function WorkspaceMenuItems() {
  const { t } = useTranslation();
  const apiError = useApiError();
  const openHandoff = useOpenHandoff();
  const { workspaces } = useTeamContext();
  const { switchWorkspace } = useOnboarding();
  const { store } = useStoreStore();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!workspaces || workspaces.length < 2) return null;

  async function choose(workspace: Workspace) {
    if (workspace.current || busyId) return;
    setBusyId(workspace.id);
    try {
      const outcome = await switchWorkspace(workspace.id);
      if (outcome.kind === 'handoff') openHandoff(outcome.handoff);
    } catch (err) {
      apiError.toast(err, { fallbackKey: 'auth.workspaces.switchFailed' });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
        {t('auth.workspaces.switchAction')}
      </DropdownMenuLabel>
      {workspaces.map((workspace) => (
        <DropdownMenuItem
          key={workspace.id}
          disabled={!workspace.available}
          onSelect={(e) => {
            // Keep the menu open while the switch is in flight.
            e.preventDefault();
            void choose(workspace);
          }}
          className="items-start gap-2"
        >
          <span className="min-w-0 flex-1">
            {/* The open shop's name comes from its shop page, which is fresher
                than the list's copy (renamed a minute ago, say). */}
            <span className="block truncate">
              {(workspace.current && store?.name?.trim()) || workspaceName(workspace, t)}
            </span>
            <span
              className={
                workspace.available
                  ? 'block truncate text-xs text-muted-foreground'
                  : 'block truncate text-xs text-destructive'
              }
            >
              {workspaceSubtitle(workspace, t)}
            </span>
          </span>
          {busyId === workspace.id ? (
            <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />
          ) : workspace.current ? (
            <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-label={t('auth.workspaces.current')} />
          ) : null}
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
    </>
  );
}
