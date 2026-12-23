import { useCallback, useEffect, useMemo, useState } from 'react';
import { History } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ActiveFilterChips,
  FilterChips,
  FilterSection,
  FilterSheet,
  FilterTriggerButton,
  type ActiveFilterChip,
} from '@/components/filters';
import { useFormatters, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { teamService } from '@/services/team.service';
import type { TeamActivityRow, TeamMember } from '@/types/team.types';
import type { TeamSetup } from './useTeamSetup';
import { eventLabel, memberName, permissionLabel } from './team-labels';

const PAGE_SIZE = 30;
/** The server refuses a window over 90 days. */
const RANGES = ['7', '30', '90'] as const;
type Range = (typeof RANGES)[number];
const OWNER_ONLY = 'owner_only';
/** Events whose sentence already starts with the person ("Ada joined the team"). */
const SELF_EVENTS = new Set(['accepted', 'invite_declined', 'left']);

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Who did what (WP-10): every change made in the shop by anyone signed in to
 * it — the team and the owner — merged with the team's own history. Only the
 * action is recorded, never what was typed. The query carries only the
 * parameters that are set: the route refuses anything it does not know.
 */
export function ActivityTab({ setup, revision }: { setup: TeamSetup; revision: number }) {
  const tr = useTranslation();
  const { t } = tr;
  const [range, setRange] = useState<Range>('30');
  const [memberId, setMemberId] = useState<string | undefined>(undefined);
  const [permission, setPermission] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<TeamActivityRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [people, setPeople] = useState<TeamMember[]>([]);

  // Everybody who ever had a seat, for "Who".
  useEffect(() => {
    teamService.listMembers({ page: 1, limit: 100 }).then(
      (res) => setPeople(res.members.filter((m) => m.status !== 'invited')),
      () => undefined,
    );
  }, []);

  const span = useMemo(() => {
    const to = new Date();
    const from = new Date(to.getTime() - Number(range) * 86_400_000);
    return { from: isoDay(from), to: isoDay(to) };
    // `revision` re-reads up to now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, revision]);

  const fetchPage = useCallback(
    (pageNo: number) =>
      teamService.activity({
        from: span.from,
        to: span.to,
        memberId,
        permission,
        page: pageNo,
        limit: PAGE_SIZE,
      }),
    [span, memberId, permission],
  );

  // A new filter replaces the list from its first page.
  useEffect(() => {
    fetchPage(1).then(
      (res) => {
        setRows(res.rows);
        setTotal(res.meta.total);
        setPage(1);
        setLoadFailed(false);
      },
      () => setLoadFailed(true),
    );
  }, [fetchPage]);

  const more = () => {
    setLoadingMore(true);
    fetchPage(page + 1)
      .then(
        (res) => {
          setRows((prev) => [...(prev ?? []), ...res.rows]);
          setTotal(res.meta.total);
          setPage(page + 1);
        },
        () => setLoadFailed(true),
      )
      .finally(() => setLoadingMore(false));
  };

  const permissionOptions = [
    { value: OWNER_ONLY, label: t('team.activity.ownerOnly') },
    ...(setup.catalog?.permissions ?? []).map((p) => ({ value: p.key, label: permissionLabel(tr, p) })),
  ];

  const chips: ActiveFilterChip[] = [];
  if (range !== '30') {
    chips.push({
      key: 'range',
      label: t('team.activity.lastDays', { count: Number(range) }),
      onRemove: () => setRange('30'),
    });
  }
  if (memberId) {
    const person = people.find((m) => m.id === memberId);
    chips.push({
      key: 'who',
      label: person ? memberName(person) : t('team.activity.who'),
      onRemove: () => setMemberId(undefined),
    });
  }
  if (permission) {
    chips.push({
      key: 'what',
      label: permissionOptions.find((o) => o.value === permission)?.label ?? permission,
      onRemove: () => setPermission(undefined),
    });
  }

  let content;
  if (rows === null && !loadFailed) {
    content = <ActivitySkeleton />;
  } else if (rows === null || (loadFailed && rows.length === 0)) {
    content = (
      <div className="py-12 text-center">
        <p className="text-sm text-muted-foreground">{t('team.activity.loadFailed')}</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() =>
            fetchPage(1).then(
              (res) => {
                setRows(res.rows);
                setTotal(res.meta.total);
                setPage(1);
                setLoadFailed(false);
              },
              () => setLoadFailed(true),
            )
          }
        >
          {t('common.actions.retry')}
        </Button>
      </div>
    );
  } else if (rows.length === 0) {
    content = (
      <div className="px-6 py-12 text-center">
        <History className="mx-auto mb-4 size-12 text-muted-foreground" />
        <p className="font-medium">{t('team.activity.empty')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('team.activity.emptyBody')}</p>
      </div>
    );
  } else {
    content = (
      <>
        <ul className="-mx-4 divide-y md:mx-0 md:rounded-xl md:border">
          {rows.map((row) => (
            <ActivityLine key={row.id} row={row} />
          ))}
        </ul>
        {rows.length < total && (
          <div className="pt-4 text-center">
            <Button variant="outline" onClick={more} disabled={loadingMore}>
              {t('team.activity.more')}
            </Button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <FilterTriggerButton onClick={() => setFiltersOpen(true)} activeCount={chips.length} />
        <ActiveFilterChips chips={chips} />
        {chips.length === 0 && (
          <span className="text-sm text-muted-foreground">{t('team.activity.lastDays', { count: Number(range) })}</span>
        )}
      </div>

      <FilterSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        activeCount={chips.length}
        onClear={() => {
          setRange('30');
          setMemberId(undefined);
          setPermission(undefined);
        }}
      >
        <FilterSection title={t('team.activity.range')}>
          <FilterChips
            options={RANGES.map((value) => ({ value, label: t('team.activity.lastDays', { count: Number(value) }) }))}
            value={range}
            onChange={(next) => setRange(next ?? '30')}
            hideAll
          />
        </FilterSection>
        <FilterSection title={t('team.activity.who')}>
          <FilterChips
            options={people.map((m) => ({ value: m.id, label: memberName(m) }))}
            value={memberId}
            onChange={setMemberId}
            allLabel={t('team.activity.anyone')}
          />
        </FilterSection>
        <FilterSection title={t('team.activity.what')}>
          <FilterChips
            options={permissionOptions}
            value={permission}
            onChange={setPermission}
            allLabel={t('team.activity.anything')}
          />
        </FilterSection>
      </FilterSheet>

      {content}
    </div>
  );
}

const OUTCOME_STYLE = {
  success: '',
  refused: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  failed: 'bg-destructive/10 text-destructive',
} as const;

function ActivityLine({ row }: { row: TeamActivityRow }) {
  const tr = useTranslation();
  const { t } = tr;
  const fmt = useFormatters();

  let actor: string;
  if (row.actor.kind === 'owner') actor = t('team.activity.actor.owner');
  else if (row.actor.kind === 'member') actor = row.actor.name?.trim() || t('team.activity.actor.member');
  else actor = t('team.activity.actor.admin');

  let subject: string | null = actor;
  let sentence: string;
  if (row.event) {
    const name = row.event.memberName?.trim() || t('team.activity.actor.member');
    sentence = eventLabel(tr, row.event.type, name);
    if (SELF_EVENTS.has(row.event.type)) subject = null;
  } else {
    const label = row.permission ? permissionLabel(tr, row.permission) : '';
    sentence = t('team.activity.used', { permission: label });
  }

  const outcome = row.activity?.outcome;

  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          {subject && <span className="font-medium">{subject} </span>}
          {sentence}
        </p>
        <p className="text-xs text-muted-foreground">{fmt.dateTime(row.at)}</p>
      </div>
      {outcome && outcome !== 'success' && (
        <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-medium', OUTCOME_STYLE[outcome])}>
          {t(`team.activity.outcome.${outcome}`)}
        </span>
      )}
    </li>
  );
}

function ActivitySkeleton() {
  return (
    <div className="-mx-4 divide-y md:mx-0 md:rounded-xl md:border">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="space-y-2 px-4 py-3">
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
}
