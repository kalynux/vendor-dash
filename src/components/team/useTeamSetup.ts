import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from '@/i18n';
import { teamService } from '@/services/team.service';
import type { TeamCatalog, TeamLocation, TeamRoles, TeamSeats } from '@/types/team.types';

/**
 * What every tab of the team screen reads: the roles, the permission catalog,
 * the shop's locations and the seat count. Loaded once per visit; a dialog
 * calls `refreshRoles` / `refreshSeats` after a change instead of reloading
 * everything.
 */
export interface TeamSetup {
  roles: TeamRoles | null;
  catalog: TeamCatalog | null;
  locations: TeamLocation[];
  seats: TeamSeats | null;
  /** Set when the first load failed and nothing is on screen yet. */
  error: unknown;
  loaded: boolean;
  refetch: () => Promise<void>;
  refreshRoles: () => Promise<void>;
  refreshSeats: () => Promise<void>;
}

export function useTeamSetup(): TeamSetup {
  const { locale } = useTranslation();
  const [catalog, setCatalog] = useState<TeamCatalog | null>(null);
  const [locations, setLocations] = useState<TeamLocation[]>([]);
  const [roles, setRoles] = useState<TeamRoles | null>(null);
  const [seats, setSeats] = useState<TeamSeats | null>(null);
  const [error, setError] = useState<unknown>(null);

  const refetch = useCallback(
    () =>
      Promise.all([
        teamService.catalog(),
        teamService.locations(),
        teamService.roles(locale),
        teamService.seats(),
      ]).then(
        ([nextCatalog, nextLocations, nextRoles, nextSeats]) => {
          setCatalog(nextCatalog);
          setLocations(nextLocations);
          setRoles(nextRoles);
          setSeats(nextSeats);
          setError(null);
        },
        (err: unknown) => setError(err),
      ),
    [locale],
  );

  // A refresh after a change keeps what is on screen if it fails.
  const refreshRoles = useCallback(
    () => teamService.roles(locale).then(setRoles, () => undefined),
    [locale],
  );
  const refreshSeats = useCallback(() => teamService.seats().then(setSeats, () => undefined), []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return {
    roles,
    catalog,
    locations,
    seats,
    error,
    loaded: roles !== null && catalog !== null,
    refetch,
    refreshRoles,
    refreshSeats,
  };
}
