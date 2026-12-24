import { useLocation } from 'react-router-dom';
import {
  AppWindow,
  Ban,
  Building2,
  ExternalLink,
  PauseCircle,
  ShoppingBag,
  Store,
  UserMinus,
  type LucideIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useTranslation, type TranslationKey } from '@/i18n';
import {
  readSignedOutApps,
  readSignedOutNotice,
  type NoticeApp,
  type SignedOutNotice,
} from '@/lib/signed-out-notice';
import { storefrontUrl } from '@/lib/storefront/urls';
import { openExternal } from '@/platform/browser';

const COPY: Record<SignedOutNotice, { icon: LucideIcon; text: TranslationKey; hint?: TranslationKey }> = {
  shopClosed: { icon: Store, text: 'account.closure.signedOut' },
  vendorSuspended: { icon: Ban, text: 'auth.notice.vendorSuspended' },
  businessUnavailable: {
    icon: Building2,
    text: 'auth.notice.businessUnavailable',
    hint: 'auth.notice.otherWorkspacesHint',
  },
  seatSuspended: { icon: PauseCircle, text: 'auth.notice.seatSuspended', hint: 'auth.notice.otherWorkspacesHint' },
  seatRemoved: { icon: UserMinus, text: 'auth.notice.seatRemoved', hint: 'auth.notice.otherWorkspacesHint' },
  shopperAccount: { icon: ShoppingBag, text: 'auth.notice.shopperAccount' },
  otherApp: { icon: AppWindow, text: 'auth.notice.otherApp', hint: 'auth.notice.otherAppHint' },
  noWorkspace: { icon: Store, text: 'auth.notice.noWorkspace' },
};

/** Button label (with an address) and plain name (without one) for each app. */
const APP_COPY: Record<NoticeApp['app'], { open: TranslationKey; name: TranslationKey }> = {
  vendor: { open: 'auth.notice.apps.vendor.open', name: 'auth.notice.apps.vendor.name' },
  agency: { open: 'auth.notice.apps.agency.open', name: 'auth.notice.apps.agency.name' },
  agent: { open: 'auth.notice.apps.agent.open', name: 'auth.notice.apps.agent.name' },
  customer: { open: 'auth.notice.apps.customer.open', name: 'auth.notice.apps.customer.name' },
};

/**
 * The apps to offer. The server names them since 2026-12-24 (`details.apps`).
 * The website is the one address this app knows itself, so a shopper account
 * always gets its link — also from an older server that names nothing, or one
 * with no storefront address set.
 */
function appsToOffer(notice: SignedOutNotice, apps: NoticeApp[]): NoticeApp[] {
  if (notice !== 'otherApp' && notice !== 'shopperAccount') return [];
  const offered = apps.map((entry) =>
    entry.app === 'customer' && !entry.url ? { ...entry, url: storefrontUrl('/') } : entry,
  );
  if (notice === 'shopperAccount' && !offered.some((entry) => entry.app === 'customer')) {
    offered.push({ app: 'customer', url: storefrontUrl('/') });
  }
  return offered;
}

/**
 * Why the person is on the sign-in screen, when there is a reason worth saying.
 *
 * Reads the router state by default (the `auth:logout` listener and the
 * workspace screens put it there); the phone app's sign-in form passes
 * `notice` and `apps` itself for a refusal it just received, so the words are
 * the same whichever way the person arrived. Renders nothing without a notice.
 *
 * `otherApp` and `shopperAccount` offer one button per app the server named
 * ("Open the agency app", "Shop on the website"); an app with no address is
 * named in plain text. When the server named none, `otherApp` keeps its
 * general hint instead.
 */
export function SignedOutNoticeBanner({
  notice: override,
  apps: appsOverride,
}: {
  notice?: SignedOutNotice | null;
  apps?: NoticeApp[];
}) {
  const { t } = useTranslation();
  const { state } = useLocation();
  const notice = override ?? readSignedOutNotice(state);
  if (!notice) return null;

  const { icon: Icon, text, hint } = COPY[notice];
  const apps = appsToOffer(notice, override ? (appsOverride ?? []) : readSignedOutApps(state));
  const showHint = hint && !(notice === 'otherApp' && apps.length > 0);

  return (
    <div
      role="status"
      className="space-y-2 rounded-lg border border-border bg-background px-3 py-2.5 text-left text-sm"
    >
      <p className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span className="font-medium">{t(text)}</span>
      </p>
      {showHint && <p className="pl-6 text-muted-foreground">{t(hint)}</p>}
      {apps.length > 0 && (
        <ul className="flex flex-wrap gap-2 pl-6">
          {apps.map(({ app, url }) => (
            <li key={app}>
              {url ? (
                <Button variant="outline" size="sm" className="h-10 gap-2" asChild>
                  <a
                    href={url}
                    onClick={(e) => {
                      // The phone app opens it in the in-app browser; the web
                      // build follows the link like any other.
                      e.preventDefault();
                      void openExternal(url);
                    }}
                  >
                    <ExternalLink className="size-4" />
                    {t(APP_COPY[app].open)}
                  </a>
                </Button>
              ) : (
                <span className="flex h-10 items-center text-muted-foreground">{t(APP_COPY[app].name)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
