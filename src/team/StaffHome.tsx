import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { applyAccess, navFor } from '@/config/navigation';
import { useVendorKind } from '@/hooks/use-vendor-kind';
import { useTranslation } from '@/i18n';
import { useTeamContext } from './team-context';

/**
 * Home for a team member whose roles open none of the Overview's figures
 * (sales need `analytics.read`, recent orders `orders.read`, low stock
 * `inventory.manage`). Instead of an empty dashboard: the screens they can
 * open, one tap each — the same list as their menu.
 */
export function StaffHome() {
  const { t } = useTranslation();
  const team = useTeamContext();
  const kind = useVendorKind();
  const { primary } = applyAccess(navFor(kind, { fileLibrary: team.canUseFileLibrary, assistantAlerts: false }), team);
  const items = primary.filter((item) => item.id !== 'overview' && !item.disabled);

  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{t('teamSeat.home.title')}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('teamSeat.home.empty')}</p>
      ) : (
        <ul className="divide-y divide-border md:rounded-lg md:border">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.id}>
                <Link
                  to={item.path}
                  className="flex items-center gap-3 py-3 text-sm font-medium transition-colors hover:bg-muted/40 md:px-4"
                >
                  <Icon className="size-5 text-muted-foreground" />
                  <span className="flex-1">{t(item.labelKey)}</span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
