import { useCallback, useEffect, useState } from 'react';

import { teamMeService } from '@/services/team-me.service';
import type { TeamMembership } from '@/types/team-seat.types';

/** `GET /me/team-memberships`, once. `enabled: false` makes no request at all. */
export function useTeamMemberships(enabled: boolean) {
  const [list, setList] = useState<TeamMembership[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    teamMeService.memberships().then(
      (rows) => !cancelled && setList(rows),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, attempt]);

  const reload = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  const drop = useCallback((id: string) => setList((rows) => rows?.filter((row) => row.id !== id) ?? null), []);
  return { list, failed, reload, drop };
}
