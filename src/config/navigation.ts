import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  AlertTriangle,
  Lock,
  History,
  PackageSearch,
  Users,
  BarChart3,
  Settings,
  Store,
  MapPin,
  Bell,
  Shield,
  ShieldCheck,
  User,
  CreditCard,
  Image as ImageIcon,
  Ticket,
  CalendarClock,
  CalendarDays,
  CalendarCheck,
  Wallet,
  Gift,
  Truck,
  Link2,
  Search,
  Star,
  ScrollText,
  Receipt,
  SlidersHorizontal,
  UserCog,
  Megaphone,
  Inbox,
  Coins,
  BotMessageSquare,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';

import type { TranslationKey } from '@/i18n';
import { ACCESS, allows, type Access } from '@/team/access';
import type { TeamContextValue } from '@/team/team-context';
import type { VendorKind } from '@/lib/vendorKind';

/**
 * Single source of truth for the dashboard navigation.
 *
 * Every menu and submenu is a real route (absolute `/dashboard/...` path).
 * `disabled` is supported at both levels so items can be plan-gated later by
 * flipping a single flag — disabled items render greyed and are non-clickable.
 *
 * Labels are translation *keys*, not text. This module is read by the desktop
 * Sidebar, the MobileTabBar and the MobileMoreDrawer; resolving the key at
 * render time is what re-labels all three the instant the language changes.
 * `id` is the stable identity (React keys, expand-state maps) that `name` used
 * to serve — a translated label cannot play that role.
 *
 * Consumed by the desktop Sidebar and the MobileMoreDrawer.
 */

/**
 * Which live counter decorates an item.
 *
 * `verification` is not a count — it resolves to 1 or 0, meaning "a rejected
 * identity submission is waiting for you" or nothing. It rides the same badge
 * mechanism because a single attention dot and a count of one render
 * identically, and a second decoration system for one item is not worth its
 * weight.
 */
export type NavBadge = 'orders' | 'notifications' | 'verification' | 'assistant';

export interface NavChild {
  id: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
  /** Absolute route this child navigates to. */
  path: string;
  badge?: NavBadge;
  disabled?: boolean;
  /** What a team member must hold to see it (`@/team/access`). None = everyone. */
  access?: Access;
}

export interface NavItem {
  id: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
  /** Absolute route. For a parent with children this is its default child route. */
  path: string;
  badge?: NavBadge;
  disabled?: boolean;
  /**
   * What a team member must hold to see it. A parent with children needs no
   * entry of its own: it shows while any child does, and opens the first one.
   */
  access?: Access;
  children?: NavChild[];
}

/**
 * The WhatsApp assistant's alerts (Vendor Tools). OWNER ONLY: they carry the
 * owner's group messages, so `navFor` drops this item for a team member.
 * Both vendor kinds have it — the server opens the route to both.
 */
const ASSISTANT_NAV_ITEM: NavItem = {
  id: 'assistant',
  labelKey: 'nav.items.assistantAlerts',
  path: '/dashboard/assistant',
  icon: BotMessageSquare,
  badge: 'assistant',
  access: ACCESS.owner,
};

/**
 * The owner's team screen: members, roles, activity (api-doc/vendor/team.md).
 * OWNER ONLY — `navFor` drops it for a team member. Both vendor kinds have it.
 */
const TEAM_NAV_ITEM: NavItem = {
  id: 'team',
  labelKey: 'nav.items.team',
  path: '/dashboard/team',
  icon: UsersRound,
};

// ─── Top group (scrolls) ──────────────────────────────────────────────────────

export const PRIMARY_NAV: NavItem[] = [
  { id: 'overview', labelKey: 'nav.items.overview', path: '/dashboard', icon: LayoutDashboard },
  { id: 'orders', labelKey: 'nav.items.orders', path: '/dashboard/orders', icon: ShoppingCart, badge: 'orders', access: ACCESS.orders },
  { id: 'products', labelKey: 'nav.items.products', path: '/dashboard/products', icon: Package, access: ACCESS.products },
  {
    id: 'inventory',
    labelKey: 'nav.items.inventory',
    path: '/dashboard/inventory',
    icon: Boxes,
    // Labelled from `inventory.tabs.*` rather than `nav.items.*`: the page header
    // and the mobile pill strip read the same keys, so the three can't drift.
    children: [
      { id: 'inventory-alerts', labelKey: 'inventory.tabs.alerts', path: '/dashboard/inventory/alerts', icon: AlertTriangle, access: ACCESS.inventory },
      { id: 'inventory-reservations', labelKey: 'inventory.tabs.reservations', path: '/dashboard/inventory/reservations', icon: Lock, access: ACCESS.inventory },
      { id: 'inventory-history', labelKey: 'inventory.tabs.history', path: '/dashboard/inventory/history', icon: History, access: ACCESS.inventory },
      { id: 'inventory-requests', labelKey: 'inventory.tabs.requests', path: '/dashboard/inventory/requests', icon: PackageSearch, access: ACCESS.inventory },
      // Warehousing rent an agency charges for holding stock — NOT the plan's
      // media-storage quota, which lives on Account › Billing under the same word.
      { id: 'inventory-invoices', labelKey: 'inventory.tabs.invoices', path: '/dashboard/inventory/invoices', icon: Receipt, access: ACCESS.storageInvoices },
    ],
  },
  {
    id: 'bookings',
    labelKey: 'nav.items.bookings',
    path: '/dashboard/services',
    icon: CalendarClock,
    children: [
      { id: 'services', labelKey: 'nav.items.services', path: '/dashboard/services', icon: CalendarClock, access: ACCESS.services },
      { id: 'appointments', labelKey: 'nav.items.appointments', path: '/dashboard/services/appointments', icon: CalendarDays, access: ACCESS.bookings },
      { id: 'calendar', labelKey: 'nav.items.calendar', path: '/dashboard/services/calendar', icon: CalendarCheck, access: ACCESS.bookings },
    ],
  },
  { id: 'media', labelKey: 'nav.items.media', path: '/dashboard/media', icon: ImageIcon, access: ACCESS.files },
  { id: 'customers', labelKey: 'nav.items.customers', path: '/dashboard/customers', icon: Users, access: ACCESS.customers },
  { id: 'transactions', labelKey: 'nav.items.transactions', path: '/dashboard/transactions', icon: Receipt, access: ACCESS.money },
  { id: 'analytics', labelKey: 'nav.items.analytics', path: '/dashboard/analytics', icon: BarChart3, access: ACCESS.analytics },
  { id: 'notifications', labelKey: 'nav.items.notifications', path: '/dashboard/notifications', icon: Bell, badge: 'notifications' },
  ASSISTANT_NAV_ITEM,
  TEAM_NAV_ITEM,
  { id: 'tickets', labelKey: 'nav.items.tickets', path: '/dashboard/tickets', icon: Ticket, access: ACCESS.tickets },
  {
    id: 'agency',
    labelKey: 'nav.items.agency',
    path: '/dashboard/agency',
    icon: Truck,
    children: [
      { id: 'agency-connection', labelKey: 'nav.items.connection', path: '/dashboard/agency/connections', icon: Link2, access: ACCESS.agencyConnections },
      { id: 'agency-browse', labelKey: 'nav.items.browse', path: '/dashboard/agency/browse', icon: Search, access: ACCESS.agencyConnections },
      // Deliveries this vendor has rated. Read-only and write-once — the rating
      // itself is submitted from the order, not from here.
      { id: 'agency-reviews', labelKey: 'nav.items.deliveryReviews', path: '/dashboard/agency/reviews', icon: Star, access: ACCESS.deliveryReviews },
    ],
  },
];

// ─── Bottom group (pinned above Platform Status) ──────────────────────────────

export const FOOTER_NAV: NavItem[] = [
  {
    id: 'account',
    labelKey: 'nav.items.account',
    path: '/dashboard/account',
    icon: UserCog,
    // Mirrors the Verification child's badge onto the parent, because the parent
    // is all you can see in the two places that matter: the collapsed icon rail,
    // and the mobile More drawer, where a group's children stay folded until
    // tapped. A rejection behind a closed group is a rejection nobody reads.
    badge: 'verification',
    children: [
      { id: 'account-profile', labelKey: 'nav.items.profile', path: '/dashboard/account/profile', icon: User },
      { id: 'account-store', labelKey: 'nav.items.store', path: '/dashboard/account/store', icon: Store },
      { id: 'account-addresses', labelKey: 'nav.items.addresses', path: '/dashboard/account/addresses', icon: MapPin, access: ACCESS.addresses },
      { id: 'account-verification', labelKey: 'nav.items.verification', path: '/dashboard/account/verification', icon: ShieldCheck, badge: 'verification', access: ACCESS.owner },
      { id: 'account-security', labelKey: 'nav.items.security', path: '/dashboard/account/security', icon: Shield, disabled: false },
      { id: 'account-billing', labelKey: 'nav.items.billing', path: '/dashboard/account/billing', icon: CreditCard, access: ACCESS.billing },
      { id: 'account-payout', labelKey: 'nav.items.payout', path: '/dashboard/account/payout', icon: Wallet, access: ACCESS.payouts },
      { id: 'account-referrals', labelKey: 'nav.items.referrals', path: '/dashboard/account/referrals', icon: Gift, access: ACCESS.owner },
    ],
  },
  {
    id: 'settings',
    labelKey: 'nav.items.settings',
    path: '/dashboard/settings',
    icon: Settings,
    children: [
      { id: 'settings-policies', labelKey: 'nav.items.policies', path: '/dashboard/settings/policies', icon: ScrollText, access: ACCESS.policies },
      { id: 'settings-notifications', labelKey: 'nav.items.notifications', path: '/dashboard/settings/notifications', icon: Bell, access: ACCESS.owner },
      { id: 'settings-preferences', labelKey: 'nav.items.preferences', path: '/dashboard/settings/preferences', icon: SlidersHorizontal, access: ACCESS.preferences },
    ],
  },
];

export const ALL_NAV: NavItem[] = [...PRIMARY_NAV, ...FOOTER_NAV];

// ─── Service providers ────────────────────────────────────────────────────────
//
// A provider has no shop: no products, orders, stock, bookings, delivery,
// earnings or payouts — every one of those routes answers 403 to them. What they
// keep is the profile, plans and credits, files, the credit history, identity
// verification, tickets and notifications, plus their three own sections.
// Referrals are left out on purpose (owner's call, 2026-11-08).

export const PROVIDER_PRIMARY_NAV: NavItem[] = [
  { id: 'listings', labelKey: 'nav.items.listings', path: '/dashboard/listings', icon: Megaphone, access: ACCESS.listings },
  { id: 'leads', labelKey: 'nav.items.leads', path: '/dashboard/leads', icon: Inbox, access: ACCESS.leads },
  { id: 'credits', labelKey: 'nav.items.plansCredits', path: '/dashboard/account/billing', icon: Coins, access: ACCESS.billing },
  { id: 'transactions', labelKey: 'nav.items.creditHistory', path: '/dashboard/transactions', icon: Receipt, access: ACCESS.money },
  { id: 'media', labelKey: 'nav.items.photos', path: '/dashboard/media', icon: ImageIcon, access: ACCESS.files },
  { id: 'notifications', labelKey: 'nav.items.notifications', path: '/dashboard/notifications', icon: Bell, badge: 'notifications' },
  ASSISTANT_NAV_ITEM,
  TEAM_NAV_ITEM,
  { id: 'tickets', labelKey: 'nav.items.tickets', path: '/dashboard/tickets', icon: Ticket, access: ACCESS.tickets },
];

export const PROVIDER_FOOTER_NAV: NavItem[] = [
  {
    id: 'account',
    labelKey: 'nav.items.account',
    path: '/dashboard/account',
    icon: UserCog,
    badge: 'verification',
    children: [
      { id: 'account-profile', labelKey: 'nav.items.profile', path: '/dashboard/account/profile', icon: User },
      { id: 'account-verification', labelKey: 'nav.items.verification', path: '/dashboard/account/verification', icon: ShieldCheck, badge: 'verification', access: ACCESS.owner },
      { id: 'account-security', labelKey: 'nav.items.security', path: '/dashboard/account/security', icon: Shield },
    ],
  },
  {
    id: 'settings',
    labelKey: 'nav.items.settings',
    path: '/dashboard/settings',
    icon: Settings,
    children: [
      { id: 'settings-listings', labelKey: 'nav.items.listingSettings', path: '/dashboard/settings/listings', icon: SlidersHorizontal, access: ACCESS.listings },
      { id: 'settings-notifications', labelKey: 'nav.items.notifications', path: '/dashboard/settings/notifications', icon: Bell, access: ACCESS.owner },
    ],
  },
];

/** The two menus for a vendor kind. Sellers get exactly what they had before. */
export function navFor(
  kind: VendorKind,
  {
    fileLibrary = true,
    assistantAlerts = true,
    team = true,
  }: { fileLibrary?: boolean; assistantAlerts?: boolean; team?: boolean } = {},
): { primary: NavItem[]; footer: NavItem[] } {
  const nav = kind === 'provider'
    ? { primary: PROVIDER_PRIMARY_NAV, footer: PROVIDER_FOOTER_NAV }
    : { primary: PRIMARY_NAV, footer: FOOTER_NAV };
  if (fileLibrary && assistantAlerts && team) return nav;
  const hidden = new Set<string>();
  // A team member without an editor key (O-25): no media library. They still
  // upload wherever their work needs it — that happens inside the forms.
  if (!fileLibrary) hidden.add('media');
  // A team member: the assistant alerts are the owner's.
  if (!assistantAlerts) hidden.add('assistant');
  // A team member: managing the team is the owner's.
  if (!team) hidden.add('team');
  return { primary: nav.primary.filter((item) => !hidden.has(item.id)), footer: nav.footer };
}

/**
 * The menus as a team member sees them (owner: unchanged).
 *
 * Drops every item and child the session lacks (`access`, `@/team/access`).
 * A parent with children stays while any child does, and its own `path` becomes
 * the first child left — so tapping "Settings" never opens a tab the person
 * would be refused. Badges ride along untouched.
 */
export function applyAccess(
  nav: { primary: NavItem[]; footer: NavItem[] },
  team: Pick<TeamContextValue, 'isOwner' | 'can'>,
): { primary: NavItem[]; footer: NavItem[] } {
  if (team.isOwner) return nav;
  const filter = (items: NavItem[]): NavItem[] =>
    items.flatMap((item) => {
      if (!allows(item.access, team)) return [];
      if (!item.children) return [item];
      const children = item.children.filter((child) => allows(child.access, team));
      if (children.length === 0) return [];
      return [{ ...item, path: children[0].path, children }];
    });
  return { primary: filter(nav.primary), footer: filter(nav.footer) };
}

/**
 * Where a provider lands on `/dashboard`, and which top-level dashboard paths
 * they may open. Anything else redirects home — a provider never sees a seller screen
 * (they would only answer 403), and a seller never sees the listing sections.
 */
export const PROVIDER_HOME = '/dashboard/listings';

/**
 * A provider's bottom tab bar: Listings, Leads, the "+" button, Credits, More.
 * In bar order, which is also the order a sideways swipe walks them.
 */
export const PROVIDER_TAB_PATHS = [
  '/dashboard/listings',
  '/dashboard/leads',
  '/dashboard/account/billing',
] as const;

export const PROVIDER_SECTIONS = new Set([
  'listings',
  'leads',
  'notifications',
  'assistant',
  'team',
  'account',
  'settings',
  'transactions',
  'media',
  'tickets',
]);

/** Account and Settings tabs a provider keeps. */
export const PROVIDER_ACCOUNT_TABS = ['profile', 'verification', 'security', 'billing'] as const;
export const PROVIDER_SETTINGS_TABS = ['listings', 'notifications'] as const;

