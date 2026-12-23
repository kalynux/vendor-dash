import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Ban,
  Mail,
  MoreVertical,
  Pencil,
  RotateCcw,
  Send,
  UserMinus,
  UsersRound,
  XCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ActiveFilterChips,
  FilterChips,
  FilterSection,
  FilterSheet,
  FilterTriggerButton,
} from '@/components/filters';
import { ResponsiveModal } from '@/components/services/ResponsiveModal';
import { useApiError, useFormatters, useTranslation, type TranslationKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { teamService } from '@/services/team.service';
import type { TeamMember, TeamMemberPage, TeamMemberStatus } from '@/types/team.types';
import type { TeamSetup } from './useTeamSetup';
import { MemberAccessDialog } from './MemberAccessDialog';
import {
  MAX_RESENDS,
  displayStatus,
  errorCode,
  initials,
  memberName,
  type MemberDisplayStatus,
} from './team-labels';

const PAGE_SIZE = 20;
const STATUSES: TeamMemberStatus[] = ['active', 'invited', 'suspended', 'removed'];

type PendingAction = { kind: 'suspend' | 'remove' | 'revoke'; member: TeamMember };

/**
 * Who works in the shop: the seat counter, the list (newest first, filtered by
 * status, 20 a page) and every action on a row. Each action ends by re-reading
 * the list and the seats — a status the server moved meanwhile (another tab, the
 * plan) shows as it is now.
 */
export function MembersTab({
  setup,
  inviteOpen,
  onInviteOpenChange,
  revision,
}: {
  setup: TeamSetup;
  inviteOpen: boolean;
  onInviteOpenChange: (open: boolean) => void;
  /** Bumped by the page's refresh button. */
  revision: number;
}) {
  const { t, locale } = useTranslation();
  const apiError = useApiError();
  const [status, setStatus] = useState<TeamMemberStatus | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [list, setList] = useState<TeamMemberPage | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    () =>
      teamService.listMembers({ status, page, limit: PAGE_SIZE, lang: locale }).then(
        (next) => {
          setList(next);
          setLoadFailed(false);
        },
        () => setLoadFailed(true),
      ),
    [status, page, locale],
  );

  useEffect(() => {
    void load();
  }, [load, revision]);

  const { refreshSeats } = setup;
  const refresh = useCallback(() => {
    void load();
    void refreshSeats();
  }, [load, refreshSeats]);

  const resend = async (member: TeamMember) => {
    setBusyId(member.id);
    try {
      const result = await teamService.resendInvite(member.id);
      if (result.delivery === 'failed') toast.warning(t('team.access.deliveryFailed'));
      else toast.success(t('team.members.resent'));
    } catch (err) {
      apiError.toast(err, { fallbackKey: 'errors.unknown' });
    } finally {
      setBusyId(null);
      refresh();
    }
  };

  const reinstate = async (member: TeamMember) => {
    setBusyId(member.id);
    try {
      await teamService.reinstate(member.id);
      toast.success(t('team.members.reinstated'));
    } catch (err) {
      apiError.toast(err, { fallbackKey: 'errors.unknown' });
    } finally {
      setBusyId(null);
      refresh();
    }
  };

  const changeStatus = (next: TeamMemberStatus | undefined) => {
    setStatus(next);
    setPage(1);
  };

  const rows = list?.members ?? [];
  const meta = list?.meta;

  let content;
  if (!list && !loadFailed) {
    content = <MemberRowsSkeleton />;
  } else if (!list) {
    content = (
      <div className="py-12 text-center">
        <p className="text-sm text-muted-foreground">{t('team.loadFailed')}</p>
        <Button variant="outline" className="mt-4" onClick={() => void load()}>
          {t('common.actions.retry')}
        </Button>
      </div>
    );
  } else if (rows.length === 0) {
    content = (
      <div className="px-6 py-12 text-center">
        <UsersRound className="mx-auto mb-4 size-12 text-muted-foreground" />
        <p className="font-medium">{status ? t('team.members.emptyFiltered') : t('team.members.emptyTitle')}</p>
        {!status && <p className="mt-1 text-sm text-muted-foreground">{t('team.members.emptyBody')}</p>}
      </div>
    );
  } else {
    content = (
      <ul className="divide-y md:rounded-xl md:border">
        {rows.map((member) => (
          <MemberRow
            key={member.id}
            member={member}
            busy={busyId === member.id}
            onEdit={() => setEditing(member)}
            onResend={() => void resend(member)}
            onReinstate={() => void reinstate(member)}
            onConfirm={(kind) => setPending({ kind, member })}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-4">
      <SeatsSummary setup={setup} />

      <div className="flex items-center gap-2">
        <FilterTriggerButton
          onClick={() => setFiltersOpen(true)}
          activeCount={status ? 1 : 0}
          label={t('team.members.filterLabel')}
        />
        <ActiveFilterChips
          chips={
            status
              ? [{ key: 'status', label: t(`team.members.filter.${status}`), onRemove: () => changeStatus(undefined) }]
              : []
          }
        />
      </div>

      <FilterSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title={t('team.members.filterLabel')}
        activeCount={status ? 1 : 0}
        onClear={() => changeStatus(undefined)}
      >
        <FilterSection title={t('team.members.filterLabel')}>
          <FilterChips
            options={STATUSES.map((value) => ({ value, label: t(`team.members.filter.${value}`) }))}
            value={status}
            onChange={changeStatus}
            allLabel={t('team.members.filter.all')}
          />
        </FilterSection>
      </FilterSheet>

      <div className="-mx-4 md:mx-0">{content}</div>

      {meta && meta.pages > 1 && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {t('common.pagination.previous')}
          </Button>
          <span className="text-muted-foreground">
            {t('team.members.page', { page: meta.page, pages: meta.pages })}
          </span>
          <Button variant="outline" disabled={page >= meta.pages} onClick={() => setPage((p) => p + 1)}>
            {t('common.pagination.next')}
          </Button>
        </div>
      )}

      <MemberAccessDialog open={inviteOpen} onOpenChange={onInviteOpenChange} setup={setup} onDone={refresh} />
      <MemberAccessDialog
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        setup={setup}
        member={editing}
        onDone={refresh}
      />
      <ConfirmMemberAction pending={pending} onClose={() => setPending(null)} onDone={refresh} />
    </div>
  );
}

/** Seat usage. Inviting is the page header's button; this only explains the limit. */
function SeatsSummary({ setup }: { setup: TeamSetup }) {
  const { t } = useTranslation();
  const seats = setup.seats;
  if (!seats) return null;
  const none = seats.limit === 0;
  const full = !none && seats.used >= seats.limit;
  let hint: string | null = null;
  if (none) hint = t('team.seats.noneHint');
  else if (full) hint = t('team.seats.fullHint');
  else if (seats.pendingInvites > 0) hint = t('team.seats.pending', { count: seats.pendingInvites });

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between md:rounded-xl md:border md:p-4">
      <div className="space-y-0.5">
        <p className="font-semibold">
          {none ? t('team.seats.none') : t('team.seats.used', { used: seats.used, limit: seats.limit })}
        </p>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {(none || full) && (
        <Button asChild variant="outline" className="self-start sm:self-auto">
          <Link to="/dashboard/account/billing">{t('team.seats.upgrade')}</Link>
        </Button>
      )}
    </div>
  );
}

const STATUS_STYLE: Record<MemberDisplayStatus, string> = {
  active: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
  invited: 'bg-sky-500/12 text-sky-700 dark:text-sky-400',
  expired: 'bg-muted text-muted-foreground',
  suspended: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  removed: 'bg-muted text-muted-foreground',
};

function MemberRow({
  member,
  busy,
  onEdit,
  onResend,
  onReinstate,
  onConfirm,
}: {
  member: TeamMember;
  busy: boolean;
  onEdit: () => void;
  onResend: () => void;
  onReinstate: () => void;
  onConfirm: (kind: PendingAction['kind']) => void;
}) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const name = memberName(member);
  const shown = displayStatus(member);
  const scope = member.scopeSummary ?? {
    all: member.scope.all,
    locations: member.scope.locations?.length ?? 0,
    includeUnlocated: member.scope.includeUnlocated,
  };

  let where: string;
  if (scope.all) where = t('team.members.allLocations');
  else if (scope.locations > 0) where = t('team.members.someLocations', { count: scope.locations });
  else where = t('team.members.onlineOnly');

  let detail: string | null = null;
  if (shown === 'invited' && member.invite) {
    detail = t('team.members.invitedUntil', { date: fmt.date(member.invite.expiresAt) });
  } else if (shown === 'expired') {
    // Past the resend limit the only advice is the limit's own line below.
    if ((member.invite?.resendCount ?? 0) < MAX_RESENDS) detail = t('team.members.expired');
  } else if (shown === 'suspended' && member.suspension) {
    const known = (['owner', 'plan_quota', 'admin'] as const).find((r) => r === member.suspension?.reason) ?? 'other';
    detail = t(`team.members.suspendedReason.${known}`);
  } else if (shown === 'removed' && member.ended) {
    detail = t('team.members.endedOn', { date: fmt.date(member.ended.at) });
  } else if (member.joinedAt) {
    detail = t('team.members.joined', { date: fmt.date(member.joinedAt) });
  }

  // Only the owner's own pause can be lifted here. The plan's lifts by itself
  // when a seat frees up; Wi-Mall's is Wi-Mall's (409 otherwise).
  const reason = member.suspension?.reason;
  const notOwnPause = shown === 'suspended' && reason !== 'owner';
  const notOwnPauseText: TranslationKey | null = notOwnPause
    ? reason === 'plan_quota'
      ? 'team.members.suspendedBy.plan_quota'
      : 'team.members.suspendedBy.admin'
    : null;

  // Alerts beyond push and the inbox go to the person's own WhatsApp /
  // Telegram; without either they get only those two.
  const noChannel = shown === 'active' && member.channels && !member.channels.whatsapp && !member.channels.telegram;
  const resendsLeft = (member.invite?.resendCount ?? 0) < MAX_RESENDS;
  const invitation = shown === 'invited' || shown === 'expired';
  const seated = shown === 'active' || shown === 'suspended';
  const hasActions = invitation || seated;

  return (
    <li className="flex items-start gap-3 px-4 py-3.5">
      <div
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
      >
        {invitation ? <Mail className="size-4" /> : initials(name)}
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="truncate font-medium">{name}</p>
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', STATUS_STYLE[shown])}>
            {t(`team.members.status.${shown}`)}
          </span>
        </div>
        {member.roleLabels.length > 0 && (
          <p className="text-sm text-muted-foreground">{member.roleLabels.join(' · ')}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {where}
          {detail && <> · {detail}</>}
        </p>
        {notOwnPauseText && <p className="text-xs text-muted-foreground">{t(notOwnPauseText)}</p>}
        {invitation && !resendsLeft && <p className="text-xs text-muted-foreground">{t('team.members.resendLimit')}</p>}
        {noChannel && <p className="text-xs text-muted-foreground">{t('team.members.noChannel')}</p>}
      </div>
      {hasActions && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="-mr-2 shrink-0 tap-target"
              disabled={busy}
              aria-label={t('team.members.actionsLabel', { name })}
            >
              {busy ? <Spinner className="size-4" /> : <MoreVertical className="size-4" />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {invitation && (
              <>
                <DropdownMenuItem onClick={onResend} disabled={!resendsLeft}>
                  <Send className="mr-2 size-4" />
                  {t('team.members.actions.resend')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => onConfirm('revoke')}>
                  <XCircle className="mr-2 size-4" />
                  {t('team.members.actions.revoke')}
                </DropdownMenuItem>
              </>
            )}
            {seated && (
              <>
                <DropdownMenuItem onClick={onEdit}>
                  <Pencil className="mr-2 size-4" />
                  {t('team.members.actions.edit')}
                </DropdownMenuItem>
                {shown === 'active' && (
                  <DropdownMenuItem onClick={() => onConfirm('suspend')}>
                    <Ban className="mr-2 size-4" />
                    {t('team.members.actions.suspend')}
                  </DropdownMenuItem>
                )}
                {shown === 'suspended' && !notOwnPause && (
                  <DropdownMenuItem onClick={onReinstate}>
                    <RotateCcw className="mr-2 size-4" />
                    {t('team.members.actions.reinstate')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => onConfirm('remove')}>
                  <UserMinus className="mr-2 size-4" />
                  {t('team.members.actions.remove')}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

function MemberRowsSkeleton() {
  return (
    <div className="divide-y md:rounded-xl md:border">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-start gap-3 px-4 py-3.5">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ConfirmMemberAction({
  pending,
  onClose,
  onDone,
}: {
  pending: PendingAction | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const apiError = useApiError();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (saving) return;
    setReason('');
    setError(null);
    onClose();
  };

  if (!pending) return null;
  const { kind, member } = pending;
  const name = memberName(member);
  const withReason = kind !== 'revoke';

  const confirm = async () => {
    setSaving(true);
    setError(null);
    const why = reason.trim() || undefined;
    try {
      if (kind === 'suspend') await teamService.suspend(member.id, why);
      else if (kind === 'remove') await teamService.remove(member.id, why);
      else await teamService.revokeInvite(member.id);
      toast.success(t(`team.members.confirm.${kind}.done`, { name }));
      onDone();
      setReason('');
      onClose();
    } catch (err) {
      // The status moved underneath us: show the list as it is now.
      if (errorCode(err) === 'TEAM_MEMBER_STATUS_CONFLICT') onDone();
      setError(apiError.resolve(err, { fallbackKey: 'errors.unknown' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModal
      open
      onOpenChange={(open) => !open && close()}
      disableClose={saving}
      title={t(`team.members.confirm.${kind}.title`, { name })}
      description={t(`team.members.confirm.${kind}.body`, { name })}
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={saving}>
            {t('common.actions.cancel')}
          </Button>
          <Button variant="destructive" onClick={confirm} disabled={saving}>
            {saving && <Spinner className="mr-2 size-4" />}
            {t(`team.members.confirm.${kind}.action`)}
          </Button>
        </>
      }
    >
      {withReason && (
        <div className="space-y-1.5">
          <Label htmlFor="team-member-reason">{t('team.members.confirm.reason')}</Label>
          <Textarea
            id="team-member-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </ResponsiveModal>
  );
}
