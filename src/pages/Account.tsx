import { useState } from 'react';
import { useParams, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, LogOut } from 'lucide-react';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { BillingTab } from '@/components/billing/BillingTab';
import { ReferralTab } from '@/components/referrals/ReferralTab';
import { ProfileSettings } from '@/components/vendor-settings/ProfileSettings';
import { SecuritySettings } from '@/components/vendor-settings/SecuritySettings';
import { PayoutSetupSettings } from '@/components/vendor-settings/PayoutSetupSettings';
import { EarningsSummaryCard } from '@/components/vendor-settings/EarningsSummaryCard';
import { OwnTeamMemberships, StaffProfile } from '@/components/team-seat/StaffProfile';
import {
  DamageCompensationSection,
  EarningsAdjustmentsSection,
} from '@/components/vendor-settings/EarningsHistorySections';
import { StorefrontSettings } from '@/components/vendor-settings/StorefrontSettings';
import { BusinessAddressSettings } from '@/components/vendor-settings/BusinessAddressSettings';
import { IdentityVerificationSettings } from '@/components/vendor-settings/verification/IdentityVerificationSettings';
import { SettingsSections } from '@/components/vendor-settings/SettingsSection';
import { SubPageHeader } from '@/components/layout/SubPageHeader';
import { MobilePageHeader, type MobileHeaderAction } from '@/components/layout/MobilePageHeader';
import { SignOutDialog } from '@/components/layout/SignOutDialog';
import { useIsMobile } from '@/hooks/use-mobile';
import { useRouteSwipe } from '@/hooks/use-route-swipe';
import { useTranslation, type TranslationKey } from '@/i18n';
import { useIsProvider } from '@/hooks/use-vendor-kind';
import { PROVIDER_ACCOUNT_TABS } from '@/config/navigation';
import { useTeamContext } from '@/team/team-context';
import { WORKSPACES_PATH } from '@/lib/signed-out-notice';

const VALID_TABS = [
  'profile',
  'store',
  'addresses',
  // Verification sits next to Addresses on purpose: two of the reviewers' rules
  // are conditional on whether a business address exists, and the store sketch
  // is a drawing of one of them.
  'verification',
  'security',
  'billing',
  'payout',
  'referrals',
] as const;

/** The same tabs, as routes — what a sideways swipe walks. Order matters. */
const TAB_RING = VALID_TABS.map((tab) => `/dashboard/account/${tab}`);
/** A service provider keeps four: no store, addresses, payout or referrals. */
const PROVIDER_TAB_RING = PROVIDER_ACCOUNT_TABS.map((tab) => `/dashboard/account/${tab}`);
const DEFAULT_TAB = 'profile';

type AccountTab = (typeof VALID_TABS)[number];

/** Crumb label per tab — the sidebar's own labels, so the two always agree. */
const TAB_LABEL_KEYS: Record<AccountTab, TranslationKey> = {
  profile: 'nav.items.profile',
  store: 'nav.items.store',
  addresses: 'nav.items.addresses',
  verification: 'nav.items.verification',
  security: 'nav.items.security',
  billing: 'nav.items.billing',
  payout: 'nav.items.payout',
  referrals: 'nav.items.referrals',
};

const TAB_SUBTITLE_KEYS: Record<AccountTab, TranslationKey> = {
  profile: 'account.tabSubtitles.profile',
  store: 'account.tabSubtitles.store',
  addresses: 'account.tabSubtitles.addresses',
  verification: 'account.tabSubtitles.verification',
  security: 'account.tabSubtitles.security',
  billing: 'account.tabSubtitles.billing',
  payout: 'account.tabSubtitles.payout',
  referrals: 'account.tabSubtitles.referrals',
};

export function Account() {
  const { t } = useTranslation();
  const { tab } = useParams();
  const isMobile = useIsMobile();
  const [signOutOpen, setSignOutOpen] = useState(false);
  const navigate = useNavigate();
  const { workspaces, isOwner } = useTeamContext();
  const isProvider = useIsProvider();
  const allowedTabs: readonly string[] = isProvider ? PROVIDER_ACCOUNT_TABS : VALID_TABS;

  // Before the redirects below — a hook cannot sit behind an early return.
  useRouteSwipe(isProvider ? PROVIDER_TAB_RING : TAB_RING);

  // Branding merged into the Store tab — keep old links/bookmarks working.
  if (tab === 'branding') {
    return <Navigate to="/dashboard/account/store" replace />;
  }

  if (!tab || !allowedTabs.includes(tab)) {
    return <Navigate to={`/dashboard/account/${DEFAULT_TAB}`} replace />;
  }

  const activeTab = tab as AccountTab;
  // "Billing" for a provider is plans and credits only — say so.
  const subtitleKey: TranslationKey =
    isProvider && activeTab === 'billing'
      ? 'account.tabSubtitles.billingProvider'
      : !isOwner && activeTab === 'profile'
        ? 'teamSeat.profile.subtitle'
        : TAB_SUBTITLE_KEYS[activeTab];
  const labelKey: TranslationKey =
    isProvider && activeTab === 'billing' ? 'nav.items.plansCredits' : TAB_LABEL_KEYS[activeTab];

  /**
   * Sign out lives here, on Profile, and only on Profile.
   *
   * A packaged app has no browser chrome and no desktop header, so until this
   * existed there was **no way to sign out on a phone at all**. Profile is where
   * people look for it — it is the screen that is about *them* rather than about
   * the store — and putting it on all six Account tabs would make it six times
   * as easy to hit by accident for no extra discoverability.
   */
  const actions: MobileHeaderAction[] =
    activeTab === 'profile'
      ? [
        // Team accounts: the phone's shop switcher, beside sign-out — the
        // desktop has it in the account menu. Only with more than one shop.
        ...(workspaces && workspaces.length > 1
          ? [{
            id: 'switch-workspace',
            icon: ArrowLeftRight,
            label: t('auth.workspaces.switchAction'),
            onClick: () => navigate(WORKSPACES_PATH),
          }]
          : []),
        {
          id: 'sign-out',
          icon: LogOut,
          label: t('nav.header.logout'),
          onClick: () => setSignOutOpen(true),
          destructive: true,
        },
      ]
      : [];

  const panes = (
    <Tabs value={tab} className="w-full">
      <TabsContent value="profile" className="space-y-6">
        {/* A team member's session carries the BUSINESS's profile — not theirs
            to edit. They get their own place in the shop instead. */}
        {isOwner ? (
          <>
            <ProfileSettings />
            <OwnTeamMemberships />
          </>
        ) : (
          <StaffProfile />
        )}
      </TabsContent>

      <TabsContent value="store" className="space-y-6">
        <StorefrontSettings />
      </TabsContent>

      <TabsContent value="addresses" className="space-y-6">
        <BusinessAddressSettings />
      </TabsContent>

      <TabsContent value="verification" className="space-y-6">
        <IdentityVerificationSettings />
      </TabsContent>

      <TabsContent value="security" className="space-y-6">
        <SecuritySettings />
      </TabsContent>

      <TabsContent value="billing" className="space-y-6">
        <BillingTab />
      </TabsContent>

      <TabsContent value="payout">
        {/* One flow: on mobile Earnings and Payout Setup are separated by a
            rule instead of each sitting in its own card. */}
        <SettingsSections>
          <EarningsSummaryCard />
          <EarningsAdjustmentsSection />
          <DamageCompensationSection />
          {/* Where the money goes is the owner's alone (`payouts.setup`). */}
          {isOwner && <PayoutSetupSettings />}
        </SettingsSections>
      </TabsContent>

      <TabsContent value="referrals">
        <ReferralTab />
      </TabsContent>
    </Tabs>
  );

  if (isMobile) {
    return (
      <div className="-mx-6 -mt-6 animate-fade-in">
        {/* The crumb collapses to just the tab name: "Account ›" is redundant
            when the only way onto this screen is through the Account menu, and
            the room it costs is room the sign-out button needs. */}
        <MobilePageHeader
          title={t(labelKey)}
          description={t(subtitleKey)}
          actions={actions}
        />
        {/* `px-6` restores exactly the gutter `main` gives every other screen —
            the settings sections are laid out against it. `pb-14` is clearance
            for the floating save bar, which would otherwise cover the last
            field on the tab. */}
        <div className="px-6 pb-14 pt-4">{panes}</div>
        <SignOutDialog open={signOutOpen} onOpenChange={setSignOutOpen} />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header — "Account › <tab>", so the page names the surface you opened. */}
      <SubPageHeader
        parent={t('nav.items.account')}
        current={t(labelKey)}
        description={t(subtitleKey)}
      />
      {panes}
    </div>
  );
}
