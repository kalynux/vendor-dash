// Notification settings — mirrors `GET/PATCH /api/vendor/notification-preferences`.
// See api-doc/vendor/notifications.md.

/** The fifteen subscribable events (`preferences.*` keys). See api-doc/vendor/notifications.md. */
export type NotificationEventKey =
  | 'orderCreated'
  | 'orderCancelled'
  | 'bookingCreated'
  | 'bookingCancelled'
  | 'paymentReceivedPartial'
  | 'paymentReceivedFull'
  /** Your MEDIA-FILE quota. Unrelated to `agencyStorageUpdates` below. */
  | 'storageAlert'
  | 'connectionUpdated'
  | 'payoutUpdates'
  | 'shipmentRejected'
  | 'planUpdates'
  /**
   * Physical goods an agency warehouses for you: stock requests, depot moves,
   * and storage suspensions. Shares only a word with `storageAlert`.
   */
  | 'agencyStorageUpdates'
  /** Auto-dispatch held a cash-on-delivery shipment back over a COD limit (2026-10-02). */
  | 'codLimitUpdates'
  /** An agency proposed, edited or withdrew a delivery-fee change (2026-10-02). */
  | 'deliveryFeeProposals'
  /**
   * Someone moved, asked to move, or answered a new time for a booking —
   * all four `booking.reschedule*` types (2026-10-26). Default on.
   */
  | 'bookingRescheduled';

export type NotificationEventPreferences = Record<NotificationEventKey, boolean>;

/** The single active secondary delivery channel (in-app is always on, never a value here). */
export type SecondaryChannel = 'email' | 'telegram' | 'whatsapp';

/** Radio-group selection: in-app only, or one secondary channel. */
export type DeliveryChannelChoice = 'in-app' | SecondaryChannel;

/** Shape returned by `GET /api/vendor/notification-preferences`. */
export interface NotificationPreferences {
  /** Always true — cannot be disabled. */
  inAppEnabled: boolean;
  emailEnabled: boolean;
  telegramEnabled: boolean;
  whatsappEnabled: boolean;
  /** Live, read-only verification flags computed from the vendor's account. */
  emailVerified: boolean;
  telegramVerified: boolean;
  whatsappVerified: boolean;
  preferences: NotificationEventPreferences;
}

/** Body for `PATCH /api/vendor/notification-preferences` — all fields optional. */
export interface NotificationPreferencesUpdate {
  emailEnabled?: boolean;
  telegramEnabled?: boolean;
  whatsappEnabled?: boolean;
  preferences?: Partial<NotificationEventPreferences>;
}

export interface NotificationPreferencesResponse {
  success: boolean;
  data: NotificationPreferences;
  message?: string;
}

/** Languages a vendor can choose for rendered notifications. */
export type PreferredLanguage = 'en' | 'fr' | 'pt' | 'es' | 'ar';

// ─── In-app notification feed ──────────────────────────────────────────────
// The runtime notifications returned by `GET /api/vendor/notifications`.
// Distinct from the *preferences* types above.

/**
 * Notification `type` discriminator. Each subscribable event maps to one or more
 * types — `connectionUpdated` and `payoutUpdates` each fan out to several.
 */
export type NotificationType =
  | 'order.created'
  // 2026-11-01, preference `orderCreated`: sent instead of `order.created` for a
  // partial-payment order, once its online part is paid — never at checkout.
  | 'order.created.partial'
  | 'order.cancelled'
  | 'booking.created'
  | 'booking.cancelled'
  // 2026-10-26, preference `bookingRescheduled`, link `bookings/{bookingId}`.
  // The customer moved it (calendar/capacity services) · asks to move it
  // (manual services, yours to answer) · accepted · declined your new time.
  | 'booking.rescheduled'
  | 'booking.reschedule_requested'
  | 'booking.reschedule_accepted'
  | 'booking.reschedule_declined'
  // 2026-11-03, no preference silences these, link `bookings/{bookingId}`.
  // The customer used their one reminder · accepted · declined your proposed price.
  | 'booking.reminder'
  | 'booking.price_accepted'
  | 'booking.price_declined'
  | 'payment.received.partial'
  | 'payment.received.full'
  | 'storage.alert'
  | 'connection.request_received'
  | 'connection.approved'
  | 'connection.rejected'
  | 'connection.reapproval_needed'
  | 'payout.requested'
  | 'payout.paid'
  | 'payout.rejected'
  // A delivery agency declined a shipment; its items move to
  // `pending_agency_reassignment` and must be rerouted. `aggregateType` is `order`.
  | 'shipment.rejected'
  // Billing: the vendor's plan is nearing expiry or has expired (handed over to a
  // queued plan, or downgraded to free `starter`). `aggregateType` is `plan`.
  | 'plan.expiring'
  | 'plan.expired'
  // A stock change on a SKU an agency warehouses for you — the agency proposed
  // one (yours to answer), or answered one you proposed. `aggregateType` is
  // `stock_request`, `aggregateId` the request id. Nothing fires for `withdrawn`.
  | 'storage.stock_request.received'
  | 'storage.stock_request.approved'
  | 'storage.stock_request.rejected'
  // What the storage agency did ALONE to a product it warehouses. There is
  // nothing to approve, but a suspension takes the product OFF the storefront
  // and the agency's note is the only explanation. `aggregateType` is `product`.
  | 'storage.depot_changed'
  | 'storage.product_suspended'
  | 'storage.product_unsuspended'
  // 2026-10-02. All four are `aggregateType: 'order'` and link `orders/{orderId}`.
  // Auto-dispatch held a COD shipment back — the agency is over its cash limit,
  // or over the vendor's own `maxCashPerAgency`. Only the vendor can push it out.
  | 'shipment.cod_limit_held'
  // An agency (or its agent) wants a different delivery fee for one shipment;
  // pickup waits for the vendor's answer. `edited` = re-read before answering.
  | 'delivery_fee_proposal.received'
  | 'delivery_fee_proposal.edited'
  | 'delivery_fee_proposal.withdrawn'
  // 2026-10-04 (ADR-A11). You moved a customer-paid parcel to a dearer agency and
  // the customer declined the difference — it comes out of your earnings. Same
  // `deliveryFeeProposals` preference, links `orders/{orderId}`.
  | 'delivery_fee_proposal.customer_declined'
  // 2026-10-14 (ADR-A12). The agency answered a fee YOU proposed: accepted (it
  // already applies) or declined (the fee stays). Same preference and link.
  | 'delivery_fee_proposal.agency_approved'
  | 'delivery_fee_proposal.agency_rejected'
  // 2026-10-04 (ADR-A10). An administrator asked to close this shop; nothing
  // happens until the vendor confirms. `aggregateType` is `account`,
  // `aggregateId` the request id. No preference can mute it.
  | 'account.closure_requested'
  // A connected agency closed its account, so the connection ENDED
  // (`terminated`, `termination.reason: 'role_closed'`). `aggregateType` is `connection`.
  | 'connection.ended_by_closure'
  // 2026-11-07, service providers only. `aggregateType` is `listing`, the
  // link `listings/{listingId}`. Not mutable: each is about whether customers
  // can reach the business.
  | 'listing.approved'
  | 'listing.rejected'
  | 'listing.suspended'
  | 'listing.resumed'
  | 'listing.video_unavailable'
  // Team accounts, 2026-11-29. One location of a mixed order cannot send its
  // part. `aggregateType` is `order`, the link `orders/{orderId}`.
  | 'order.part_cannot_fulfil'
  // Team accounts, 2026-12-23. Owner only, never copied to staff, no
  // preference mutes them. `aggregateType` is `team`, `aggregateId` the
  // team-member row, the link `team`.
  | 'team.invitation_accepted'
  | 'team.invitation_declined';

/** Entity kind a notification points at, for deep-linking. */
export type NotificationAggregateType =
  /** A service provider's listing. */
  | 'listing'
  | 'order'
  | 'booking'
  | 'payment'
  /** The media-file quota — NOT agency warehousing (that is `stock_request`/`product`). */
  | 'storage'
  | 'connection'
  | 'payout'
  | 'plan'
  | 'stock_request'
  | 'product'
  /** `account.closure_requested` — `aggregateId` is the closure request id. */
  | 'account'
  /** `team.invitation_*` — the owner's team. `aggregateId` is the team-member row. */
  | 'team';

/** Channels a notification was actually delivered on. */
export type DeliveredVia = 'in-app' | 'push' | 'telegram' | 'email' | 'whatsapp';

/**
 * Click target for a notification — the deep-link into the dashboard surfaced as
 * a button (in-app and on every secondary channel). Localized in the vendor's
 * language. See api-doc/vendor/notifications.md → "The `action` object".
 */
export interface NotificationAction {
  /** Localized button text, e.g. `"View order"`. */
  label: string;
  /** Backend-relative deep-link, e.g. `"orders/665f…"`. */
  path: string;
  /** Absolute deep-link; present only when the backend has `VENDOR_APP_URL` set. */
  url?: string;
}

/** A single notification from `GET /api/vendor/notifications`. */
export interface VendorNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  aggregateType?: NotificationAggregateType;
  aggregateId?: string;
  /** Click target. `null` for the rare type with no associated screen. */
  action?: NotificationAction | null;
  deliveredVia: DeliveredVia[];
  createdAt: string;
  readAt?: string;
}

export interface NotificationListMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

/** Shape returned by `GET /api/vendor/notifications`. */
export interface NotificationListResponse {
  success: boolean;
  data: VendorNotification[];
  unreadCount: number;
  meta: NotificationListMeta;
}

export interface NotificationListParams {
  isRead?: boolean;
  page?: number;
  limit?: number;
}

// ─── Push devices (FCM) ────────────────────────────────────────────────────

/** Platform a registered push device runs on. `web` for the dashboard. */
export type DevicePlatform = 'web' | 'android' | 'ios';

/** Body for `POST /api/vendor/devices`. */
export interface DeviceRegistration {
  token: string;
  platform: DevicePlatform;
  userAgent?: string;
}

