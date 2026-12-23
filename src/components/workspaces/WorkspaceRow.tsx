import { Check, ChevronRight, Loader2 } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { fileRefUrl } from '@/services/files.service';
import type { Workspace } from '@/types/workspace.types';
import { initialsOf, workspaceName, workspaceSubtitle } from './workspace-labels';

/**
 * One workspace, as a full-width tappable row.
 *
 * A workspace that cannot be opened now is still listed — the person should
 * see it is theirs — but greyed out and not tappable, with the reason as its
 * second line ("This business is unavailable right now", O-26).
 */
export function WorkspaceRow({
  workspace,
  busy = false,
  disabled = false,
  onSelect,
}: {
  workspace: Workspace;
  /** This row's choice is in flight. */
  busy?: boolean;
  /** Another row's choice is in flight. */
  disabled?: boolean;
  onSelect: (workspace: Workspace) => void;
}) {
  const { t } = useTranslation();
  const name = workspaceName(workspace, t);
  const closed = !workspace.available;
  const logo = fileRefUrl(workspace.logo ?? null);

  return (
    <button
      type="button"
      disabled={closed || disabled || busy}
      aria-current={workspace.current ? 'true' : undefined}
      onClick={() => onSelect(workspace)}
      className={cn(
        'flex min-h-[60px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        closed ? 'cursor-not-allowed opacity-60' : 'hover:bg-muted/60 active:bg-muted',
      )}
    >
      <Avatar className="size-10 shrink-0 rounded-lg">
        {logo && <AvatarImage src={logo} alt="" className="object-cover" />}
        <AvatarFallback className="rounded-lg text-xs font-semibold">{initialsOf(name)}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{name}</span>
        <span className={cn('block truncate text-xs', closed ? 'text-destructive' : 'text-muted-foreground')}>
          {workspaceSubtitle(workspace, t)}
        </span>
      </span>
      {busy ? (
        <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
      ) : workspace.current ? (
        <Check className="size-4 shrink-0 text-primary" aria-label={t('auth.workspaces.current')} />
      ) : closed ? null : (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      )}
    </button>
  );
}
