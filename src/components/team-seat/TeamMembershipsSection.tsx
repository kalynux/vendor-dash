import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { SettingsSection } from '@/components/vendor-settings/SettingsSection';
import { useApiError, useTranslation } from '@/i18n';
import { teamMeService } from '@/services/team-me.service';
import { useTeamContext } from '@/team/team-context';
import type { TeamMembership } from '@/types/team-seat.types';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');
}

/**
 * "Teams you belong to" — the person's seats in other people's shops, each
 * with Leave. The seat this session has open is listed but cannot be left
 * from here (the server ends it on its next request — leave it from another
 * workspace, api-doc/auth/workspaces.md § The staff member's own seats).
 *
 * Renders nothing when there is nothing to leave.
 */
export function TeamMembershipsSection({
  memberships,
  currentWorkspaceId,
  onLeft,
}: {
  memberships: TeamMembership[];
  /** The session's own workspace (`TeamContext.workspaceId`), or `null` for an owner. */
  currentWorkspaceId: string | null;
  onLeft: (id: string) => void;
}) {
  const { t } = useTranslation();
  const apiError = useApiError();
  const { refreshWorkspaces } = useTeamContext();
  const [leaving, setLeaving] = useState<TeamMembership | null>(null);
  const [busy, setBusy] = useState(false);

  const others = memberships.filter((row) => row.workspaceId !== currentWorkspaceId);
  if (others.length === 0) return null;
  const hasCurrent = others.length < memberships.length;

  const confirmLeave = async () => {
    if (!leaving) return;
    setBusy(true);
    try {
      await teamMeService.leave(leaving.id);
      toast.success(t('teamSeat.teams.left', { shop: leaving.businessName }));
      onLeft(leaving.id);
      // The header switcher lists the shop until its list is read again.
      refreshWorkspaces();
      setLeaving(null);
    } catch (err) {
      apiError.toast(err, { context: 'teamSeat', fallbackKey: 'teamSeat.teams.leaveFailed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSection title={t('teamSeat.teams.title')} info={t('teamSeat.teams.info')}>
      <ul className="divide-y divide-border">
        {memberships.map((row) => {
          const isCurrent = row.workspaceId === currentWorkspaceId;
          return (
            <li key={row.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <Avatar className="size-10 rounded-lg">
                {row.logo?.url && <AvatarImage src={row.logo.url} alt="" className="object-cover" />}
                <AvatarFallback className="rounded-lg text-sm">{initials(row.businessName)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{row.businessName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {isCurrent
                    ? t('teamSeat.teams.current')
                    : row.status === 'suspended'
                      ? t('teamSeat.teams.paused')
                      : row.roleLabels.length > 0
                        ? t('teamSeat.teams.roles', { roles: row.roleLabels.join(', ') })
                        : t('teamSeat.profile.noRoles')}
                </p>
              </div>
              {!isCurrent && (
                <Button variant="outline" size="sm" onClick={() => setLeaving(row)}>
                  {t('teamSeat.teams.leave')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {hasCurrent && <p className="mt-3 text-xs text-muted-foreground">{t('teamSeat.teams.currentHint')}</p>}

      <AlertDialog open={leaving !== null} onOpenChange={busy ? undefined : (open) => !open && setLeaving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('teamSeat.teams.leaveTitle', { shop: leaving?.businessName ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('teamSeat.teams.leaveBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t('common.actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirmLeave();
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
              {t('teamSeat.teams.leaveConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsSection>
  );
}
