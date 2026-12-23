import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import { NoAccess } from '@/components/common/NoAccess';
import { PageSkeleton } from '@/components/layout/RouteSkeleton';
import { applyAccess, navFor } from '@/config/navigation';
import { useVendorKind } from '@/hooks/use-vendor-kind';
import { ACCESS, allows, pathAccess } from './access';
import { useTeamContext } from './team-context';

/** Sections whose bare path opens a default tab a team member may not hold. */
const SECTIONS_WITH_TABS = new Set(['account', 'settings', 'inventory', 'agency']);

/**
 * The dashboard's route guard for a team member.
 *
 * Wraps both route tables in `DashboardShell`. An owner passes straight through
 * — nothing about their dashboard changes. For a team member:
 *
 *   · while the team context is still loading, a skeleton — never a screen
 *     whose first request could only be refused;
 *   · a section's bare path (`/dashboard/settings`) opens the first tab of it
 *     their roles allow, instead of the default tab they may not hold;
 *   · any other screen their roles do not open shows "You don't have access"
 *     in place of the page. The menu and header stay; nobody is signed out,
 *     and the page's own requests are never made.
 */
export function RouteAccessGate({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const kind = useVendorKind();
  const team = useTeamContext();

  if (team.isOwner) return <>{children}</>;
  if (!team.ready) return <PageSkeleton />;

  const [, , section, tab] = pathname.split('/');
  // Inventory's bare path redirects itself and carries `?view=` across; with
  // the stock key every tab it can pick is theirs, so let it.
  const pageRedirects = section === 'inventory' && allows(ACCESS.inventory, team);
  if (section && !tab && SECTIONS_WITH_TABS.has(section) && !pageRedirects) {
    const nav = applyAccess(navFor(kind), team);
    const item = [...nav.primary, ...nav.footer].find(
      (entry) => entry.children && entry.path.startsWith(`/dashboard/${section}/`),
    );
    if (item) return <Navigate to={`${item.path}${search}`} replace />;
  }

  if (!allows(pathAccess(pathname, kind), team)) {
    return <NoAccess body="teamSeat.noAccess.body" />;
  }
  return <>{children}</>;
}
