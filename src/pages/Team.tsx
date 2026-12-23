import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MobilePageHeader } from '@/components/layout/MobilePageHeader';
import { RefreshButton } from '@/components/common/RefreshButton';
import { NoAccess } from '@/components/common/NoAccess';
import { ActivityTab } from '@/components/team/ActivityTab';
import { MembersTab } from '@/components/team/MembersTab';
import { RolesTab } from '@/components/team/RolesTab';
import { useTeamSetup } from '@/components/team/useTeamSetup';
import { useIsMobile } from '@/hooks/use-mobile';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { isOwnerOnlyForbidden, useTeamContext } from '@/team/team-context';

const TABS = ['members', 'roles', 'activity'] as const;
type TeamTab = (typeof TABS)[number];

/**
 * The owner's team screen (api-doc/vendor/team.md): who works in the shop,
 * with which roles and where; the shop's own roles; and who did what.
 *
 * OWNER ONLY. A team member is sent home; if the server still refuses — the
 * team context failed to load, say — the page says so and nobody is signed out.
 */
export function Team() {
  const { ready, isOwner } = useTeamContext();
  if (ready && !isOwner) return <Navigate to="/dashboard" replace />;
  if (!ready) return <TeamSkeleton />;
  return <TeamScreen />;
}

function TeamScreen() {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('tab');
  const tab: TeamTab = (TABS as readonly string[]).includes(requested ?? '') ? (requested as TeamTab) : 'members';
  const setup = useTeamSetup();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [revision, setRevision] = useState(0);

  if (isOwnerOnlyForbidden(setup.error)) {
    return <NoAccess title="errors.contexts.team.AUTH_TEAM_PERMISSION_FORBIDDEN" />;
  }

  const seats = setup.seats;
  const canInvite = tab === 'members' && !!seats && seats.limit > 0 && seats.used < seats.limit;

  const refresh = () => {
    setRevision((r) => r + 1);
    return setup.refetch();
  };

  const selectTab = (next: TeamTab) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'members') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  let content;
  if (!setup.loaded && !setup.error) {
    content = <TeamBodySkeleton />;
  } else if (!setup.loaded) {
    content = (
      <div className="py-12 text-center">
        <p className="text-sm text-muted-foreground">{t('team.loadFailed')}</p>
        <Button variant="outline" className="mt-4" onClick={() => void setup.refetch()}>
          {t('common.actions.retry')}
        </Button>
      </div>
    );
  } else if (tab === 'members') {
    content = (
      <MembersTab setup={setup} inviteOpen={inviteOpen} onInviteOpenChange={setInviteOpen} revision={revision} />
    );
  } else if (tab === 'roles') {
    content = <RolesTab setup={setup} />;
  } else {
    content = <ActivityTab setup={setup} revision={revision} />;
  }

  return (
    <div className={cn('animate-fade-in', isMobile ? '-mx-6 -mt-6' : 'space-y-6')}>
      {isMobile ? (
        <MobilePageHeader
          title={t('team.title')}
          description={t('team.subtitle')}
          onRefresh={refresh}
          actions={
            canInvite
              ? [{ id: 'invite', icon: UserPlus, label: t('team.members.invite'), onClick: () => setInviteOpen(true) }]
              : undefined
          }
        />
      ) : (
        <div className="flex items-center gap-3">
          <RefreshButton onRefresh={refresh} />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold">{t('team.title')}</h1>
            <p className="text-muted-foreground">{t('team.subtitle')}</p>
          </div>
          {canInvite && (
            <Button onClick={() => setInviteOpen(true)}>
              <UserPlus className="size-4" />
              {t('team.members.invite')}
            </Button>
          )}
        </div>
      )}

      <div className={cn(isMobile && 'px-4 pt-3 pb-28', 'space-y-5')}>
        <div role="tablist" aria-label={t('team.title')} className="flex gap-1 rounded-xl bg-muted p-1 md:inline-flex">
          {TABS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => selectTab(value)}
              className={cn(
                'h-11 flex-1 rounded-lg px-4 text-sm font-medium transition-colors md:h-8 md:flex-none',
                tab === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t(`team.tabs.${value}`)}
            </button>
          ))}
        </div>
        {content}
      </div>
    </div>
  );
}

function TeamBodySkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
    </div>
  );
}

function TeamSkeleton() {
  return (
    <div className="space-y-6 p-4 md:p-0">
      <Skeleton className="h-8 w-40" />
      <TeamBodySkeleton />
    </div>
  );
}
