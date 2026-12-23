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
import { readSignedOutNotice, type SignedOutNotice } from '@/lib/signed-out-notice';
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

/**
 * Why the person is on the sign-in screen, when there is a reason worth saying.
 *
 * Reads the router state by default (the `auth:logout` listener and the
 * workspace screens put it there); the phone app's sign-in form passes
 * `notice` itself for a refusal it just received, so the words are the same
 * whichever way the person arrived. Renders nothing without a notice.
 *
 * `shopperAccount` carries the one link: the storefront, where a shopper
 * account belongs. `otherApp` names the other apps but links to none — the
 * server sends no address for them with this answer.
 */
export function SignedOutNoticeBanner({ notice: override }: { notice?: SignedOutNotice | null }) {
  const { t } = useTranslation();
  const { state } = useLocation();
  const notice = override ?? readSignedOutNotice(state);
  if (!notice) return null;

  const { icon: Icon, text, hint } = COPY[notice];
  const shopUrl = storefrontUrl('/');

  return (
    <div
      role="status"
      className="space-y-2 rounded-lg border border-border bg-background px-3 py-2.5 text-left text-sm"
    >
      <p className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span className="font-medium">{t(text)}</span>
      </p>
      {hint && <p className="pl-6 text-muted-foreground">{t(hint)}</p>}
      {notice === 'shopperAccount' && (
        <div className="pl-6">
          <Button variant="outline" size="sm" className="h-10 gap-2" asChild>
            <a
              href={shopUrl}
              onClick={(e) => {
                // The phone app opens it in the in-app browser; the web build
                // follows the link like any other.
                e.preventDefault();
                void openExternal(shopUrl);
              }}
            >
              <ExternalLink className="size-4" />
              {t('auth.notice.goToStorefront')}
            </a>
          </Button>
        </div>
      )}
    </div>
  );
}
