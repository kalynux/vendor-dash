import { useCallback } from 'react';

import type { VendorKind } from '@/lib/vendorKind';
import { FILE_LIBRARY_KEYS, useTeamContext, type TeamContextValue } from './team-context';

/**
 * What a team member must hold to open a screen, a menu item or a button.
 *
 * Derived from the backend's route guards (jovi-mall `requirePermission(...)` /
 * `.ownerOnly()` / `.personal()` on every `/api/vendor/*` and `/api/me/*` route a
 * screen calls; the keys are `team-permission.catalog.ts`). The server still
 * refuses on every route — this only keeps a member from being shown, or from
 * firing, what can only be refused.
 *
 *   `undefined`  — everyone: a personal route (notifications, security, the
 *                  shop page read since 2026-12-23, the file upload).
 *   `anyOf`      — one of these keys is enough.
 *   `allOf`      — a screen whose first load needs every one of them.
 *   `'owner'`    — never a team member, whatever their roles.
 *
 * An owner passes everything. So does everybody while the team context is
 * still loading for a session that looks like the owner's — see
 * `TeamContextProvider`, which knows a staff session from the first render.
 */
export type Access = { anyOf: readonly string[] } | { allOf: readonly string[] } | 'owner';

const any = (...keys: string[]): Access => ({ anyOf: keys });
const all = (...keys: string[]): Access => ({ allOf: keys });

/**
 * The table, by what a screen does. One entry per thing the menus, the "+"
 * menu, the search and the route guard need, so the four can never disagree.
 */
export const ACCESS = {
  // Sellers
  orders: any('orders.read'), // GET /vendor/orders
  products: any('catalog.read'), // GET /vendor/products
  productEdit: any('catalog.manage'), // create / PATCH /vendor/products
  inventory: any('inventory.manage'), // /vendor/inventory/*, /vendor/stock-requests
  storageInvoices: any('delivery.manage'), // GET /vendor/storage-invoices
  services: any('catalog.read'), // the service products: GET /vendor/products
  serviceEdit: any('catalog.manage'),
  bookings: any('bookings.read'), // GET /vendor/bookings, /calendar
  customers: any('customers.read'), // GET /vendor/customers
  analytics: any('analytics.read'), // GET /vendor/analytics/*
  agencyConnections: any('delivery.manage'), // /vendor/agency-connections
  // Delivery work beyond the connections: fee proposals, COD and delivery
  // terms, the default agency, the agency list.
  delivery: any('delivery.manage'),
  deliveryReviews: any('reviews.reply'), // GET /vendor/reviews
  addresses: any('store.edit'), // PATCH /vendor/profile { business_addresses }
  policies: any('store.edit', 'delivery.manage'), // the tab holds both kinds of card
  policiesStore: any('store.edit'), // policies + partial payment
  policiesDelivery: any('delivery.manage'), // delivery terms + COD terms
  // Auto-redirect (delivery.manage) and auto-cancel (store.edit) load together.
  preferences: all('delivery.manage', 'store.edit'),
  payouts: any('money.read'), // GET /vendor/earnings*
  requestPayout: any('payouts.request'), // POST /vendor/earnings/payout
  // Both kinds
  money: any('money.read'), // GET /vendor/transactions
  billing: any('billing.manage'), // /vendor/plans, /plan, /credits, /settings
  tickets: any('tickets.manage'), // /vendor/tickets
  files: any(...FILE_LIBRARY_KEYS), // GET /files (O-25)
  // Providers
  listings: any('listings.manage'), // /vendor/listings, /vendor/listing-settings
  leads: any('leads.read'), // /vendor/leads
  // Owner only: identity verification, payout setup, closing the shop, the
  // shared notification channel, the referral program (own workspace only),
  // the assistant alerts.
  owner: 'owner',
} as const satisfies Record<string, Access>;

export function allows(access: Access | undefined, team: Pick<TeamContextValue, 'isOwner' | 'can'>): boolean {
  if (!access || team.isOwner) return true;
  if (access === 'owner') return false;
  if ('anyOf' in access) return access.anyOf.some((key) => team.can(key));
  return access.allOf.every((key) => team.can(key));
}

/** `allows` bound to this session. */
export function useAllows(): (access: Access | undefined) => boolean {
  const team = useTeamContext();
  return useCallback((access) => allows(access, team), [team]);
}

const SELLER_ACCOUNT_TABS: Record<string, Access | undefined> = {
  profile: undefined,
  store: undefined,
  addresses: ACCESS.addresses,
  verification: ACCESS.owner,
  security: undefined,
  billing: ACCESS.billing,
  payout: ACCESS.payouts,
  referrals: ACCESS.owner,
  closure: ACCESS.owner,
};

const SETTINGS_TABS: Record<string, Access | undefined> = {
  policies: ACCESS.policies,
  // Staff may read the shop's preferences, never change them — nothing to show.
  notifications: ACCESS.owner,
  preferences: ACCESS.preferences,
  listings: ACCESS.listings,
};

const INVENTORY_TABS: Record<string, Access> = {
  alerts: ACCESS.inventory,
  reservations: ACCESS.inventory,
  history: ACCESS.inventory,
  requests: ACCESS.inventory,
  invoices: ACCESS.storageInvoices,
};

/**
 * What a `/dashboard/...` path needs. `undefined` for a path everyone may open
 * (or one this table does not know — the page then behaves as before).
 */
export function pathAccess(pathname: string, kind: VendorKind): Access | undefined {
  const [section, tab] = pathname
    .replace(/^\/dashboard\/?/, '')
    .split('?')[0]
    .split('/')
    .filter(Boolean);
  switch (section) {
    case undefined:
    case 'notifications':
      return undefined;
    case 'assistant':
    case 'team':
      return ACCESS.owner;
    case 'transactions':
      return ACCESS.money;
    case 'media':
      return ACCESS.files;
    case 'tickets':
      return ACCESS.tickets;
    case 'account':
      if (kind === 'provider' && tab === 'billing') return ACCESS.billing;
      return tab ? SELLER_ACCOUNT_TABS[tab] : undefined;
    case 'settings':
      return tab ? SETTINGS_TABS[tab] : undefined;
  }
  if (kind === 'provider') {
    if (section === 'listings') return ACCESS.listings;
    if (section === 'leads') return ACCESS.leads;
    return undefined;
  }
  switch (section) {
    case 'orders':
      return ACCESS.orders;
    case 'products':
      return ACCESS.products;
    case 'product-upload':
      return ACCESS.productEdit;
    // The product's own page is also where it is read — a reader may open it.
    case 'product-edit':
      return ACCESS.products;
    case 'inventory':
      return tab ? INVENTORY_TABS[tab] : any('inventory.manage', 'delivery.manage');
    case 'services':
      if (tab === 'appointments' || tab === 'calendar') return ACCESS.bookings;
      return ACCESS.services;
    case 'service-upload':
      return ACCESS.serviceEdit;
    case 'service-edit':
      return ACCESS.services;
    case 'customers':
      return ACCESS.customers;
    case 'analytics':
      return ACCESS.analytics;
    case 'agency':
      if (tab === 'reviews') return ACCESS.deliveryReviews;
      return tab ? ACCESS.agencyConnections : any('delivery.manage', 'reviews.reply');
    default:
      return undefined;
  }
}

/** Whether this session may open a `/dashboard/...` path. */
export function usePathAllowed(kind: VendorKind): (path: string) => boolean {
  const ok = useAllows();
  return useCallback((path) => ok(pathAccess(path, kind)), [ok, kind]);
}
