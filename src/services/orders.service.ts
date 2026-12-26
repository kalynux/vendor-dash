import { api } from './api';
import { apiErrorMessage, tStatic, type TranslationKey } from '@/i18n';
import { fileRefUrl } from '@/services/files.service';
import { refreshPendingOrdersCount } from '@/lib/pending-orders-count';
import type { FileRef } from '@/types/file.types';
import type { CodLimitForce, CodLimitHold } from '@/types/cod-limits.types';
import type { DeliveryFeeProposal } from '@/types/delivery-fee-proposals.types';
import type { OrderPartialPayment } from '@/types/partial-payment.types';
import type { Order, OrderItem, OrderLinePriceSource, Customer, OrderTimelineEvent, Entitlement, TimelineEventType, DisputeHold, OrderItemDelivery, OrderDeliveryTimelineEntry, VendorSettableStatus, PaymentMethod, DeliveryPayer, DeliveryPayerReason, ShipmentDeliveryFee, OrderLocationPart } from '@/types';

// ─── Error Handling ────────────────────────────────────────────────────────────

/**
 * Friendly, user-facing labels for known order/entitlement error codes.
 * Falls back to the backend `err.message` for any unmapped code (see
 * getOrderErrorMessage). Mirrors the REFUND_ERROR_LABELS pattern.
 */
export const ORDER_ERROR_LABELS: Record<string, string> = {
  // status transitions (PATCH /vendor/orders/:id/status)
  ORDER_PAYMENT_REQUIRED: "This order can't be processed because its payment hasn't been completed.",
  ORDER_PAYMENT_FAILED_STATE: "Payment for this order failed, so it can't be moved forward.",
  ORDER_TERMINAL_STATE: 'This order is in a final state and can no longer be updated.',
  ORDER_INVALID_TRANSITION: "That status change isn't allowed from the order's current status.",
  ORDER_WRONG_TYPE: "That action doesn't apply to this order's type.",
  ORDER_DISPUTE_HOLD: "This order is frozen by an open payment dispute and can't be advanced until it settles.",
  ORDER_NOT_FOUND: 'This order could no longer be found.',
  ORDER_DELIVERY_AGENCY_NOT_FOUND: 'No delivery agency is assigned to this order.',
  // item-level delivery-agency reassignment (PATCH /vendor/orders/:id/delivery-agency)
  ORDER_ITEM_NOT_FOUND: 'This item could no longer be found on the order.',
  ORDER_ITEM_NOT_REASSIGNABLE: "This item has already been dispatched and can't be reassigned to a different agency.",
  // dispatch / bulk dispatch / change-agency over a COD cash limit (2026-10-02) — resend with `force: true`
  COD_AGENCY_LIMIT_EXCEEDED: 'This delivery agency is already holding as much cash on delivery as it may.',
  // same three calls, agency barred from cash on delivery (2026-10-10) — ⛔ never resend with `force`, change agency
  COD_AGENCY_RESTRICTED: 'This agency cannot take cash-on-delivery shipments at the moment. Choose another agency.',
  // entitlements (revoke/restore)
  DIGITAL_ENTITLEMENT_NOT_FOUND: 'This entitlement could no longer be found.',
  DIGITAL_ENTITLEMENT_ALREADY_REVOKED: 'This entitlement has already been revoked.',
  DIGITAL_ENTITLEMENT_NOT_REVOKED: 'This entitlement is not currently revoked.',
  DIGITAL_ENTITLEMENT_EXPIRED: "This entitlement has expired and can't be restored.",
  DIGITAL_ENTITLEMENT_UNAUTHORIZED: "You don't have access to this entitlement.",
};

/**
 * Resolve a localized, user-safe message for any error thrown by an order API
 * call. Order-specific wording lives under `errors.contexts.order` in the
 * catalogs; everything else falls through to the shared code messages.
 */
export function getOrderErrorMessage(err: unknown): string {
  return apiErrorMessage(err, { context: 'order', fallbackKey: 'orders.errors.loadFailed' });
}

// ─── API Response Types ────────────────────────────────────────────────────────

/** Raw `dispute_hold` shape on an order (snake_case from the API). */
interface ApiDisputeHold {
  active: boolean;
  disputed_at?: string | null;
  resolved_at?: string | null;
  gateway_dispute_id?: string | null;
  reason?: string | null;
}

/** A single shipment's delivery info (per-item and order-level overview share this shape). */
interface ApiOrderDelivery {
  agencyId?: string;
  agencyName?: string;
  /** Added 2026-09-27 — `kyc_details.legit_verified`; absent on older servers. */
  agencyVerified?: boolean;
  agencyPhone?: string;
  deliveryStatus?: string;
  shipmentId?: string;
  /** Platform-generated `ACR-YYMMDD-HHMMSS-XXXXX`; `null` only on legacy shipments. */
  trackingNumber?: string | null;
  /** 2026-10-04 — this shipment's delivery money; `null` before a shipment exists. */
  deliveryFee?: ShipmentDeliveryFee | null;
  /** Set only on `items[].delivery` when the agency declined the item's shipment; `null` otherwise. */
  rejection?: {
    reason: string;
    note?: string | null;
    rejectedAt: string;
  } | null;
  agent?: {
    id: string;
    name: string;
    phone?: string;
    /** Populated file object (or `null`); legacy `avatarUrl` string still tolerated. */
    avatar?: FileRef | string | null;
    /** Added 2026-09-27 — `kyc.status === 'verified'`; absent on older servers. */
    verified?: boolean;
  } | null;
  /** 2026-10-02 — auto-dispatch held this COD shipment back. */
  codLimitHold?: CodLimitHold | null;
  /** 2026-10-02 — dispatched over a COD limit on purpose. */
  codLimitForce?: CodLimitForce | null;
}

/** One entry in the merged, per-agency shipment status history returned as `deliveryTimeline`. */
interface ApiDeliveryTimelineEntry {
  shipmentId: string;
  agencyId: string;
  agencyName: string;
  agencyVerified?: boolean;
  status: string;
  changedAt: string;
  changedByRole: string;
}

interface ApiOrderListItem {
  id: string;
  orderNumber: string;
  orderType: 'physical' | 'digital';
  fulfillmentStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  partialPayment?: OrderPartialPayment | null;
  dispute_hold?: ApiDisputeHold | null;
  customer: {
    id: string;
    name: string;
    email: string;
    avatar?: FileRef | string | null;
  };
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  currency: string;
  itemCount: number;
  createdAt: string;
  /** 2026-10-02 — a shipment of this order is held over a COD limit. */
  codLimitHeld?: boolean;
  /** 2026-10-04 — who paid delivery; `null` on a digital order. */
  deliveryPayer?: DeliveryPayer | null;
  /** 2026-11-27 (team accounts) — one part per collection place. */
  locationParts?: OrderLocationPart[];
}

interface ApiOrderDetail {
  id: string;
  orderNumber: string;
  orderType: 'physical' | 'digital';
  fulfillmentStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  partialPayment?: OrderPartialPayment | null;
  paymentIntentId?: string;
  dispute_hold?: ApiDisputeHold | null;
  customer: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    avatar?: FileRef | string | null;
    orderCount: number;
    totalSpent: number;
  } | null;
  shippingAddress?: {
    street: string;
    city: string;
    state: string;
    country: string;
  } | null;
  items: Array<{
    id: string;
    productId: string;
    variantId?: string;
    title: string;
    variantTitle?: string;
    sku: string;
    optionsSnapshot?: string;
    quantity: number;
    price: number;
    subtotal: number;
    currency: string;
    delivery?: ApiOrderDelivery | null;
    /** 2026-12-25 — `listed` | `negotiated` | `repeat`; absent on older servers. */
    priceSource?: string;
    /** 2026-12-25 — the earlier order on a `repeat` line, else `null`. */
    repeatOfOrderId?: string | null;
  }>;
  priceBreakdown: {
    base: number;
    tax: number;
    discount: number;
    /** What the CUSTOMER paid for delivery (2026-10-04) — `0` when free for them. */
    shipping: number;
    /** 2026-10-04 — delivery taken out of your earnings; `null` on digital / unpriced. */
    vendorBorneDelivery?: number | null;
    total: number;
  };
  /** 2026-10-04 — who paid delivery and why; `null` on a digital order. */
  deliveryPayer?: DeliveryPayer | null;
  deliveryPayerReason?: DeliveryPayerReason | null;
  totalAmount: number;
  currency: string;
  /** Order-level shipment overview (one entry per agency/shipment). Null for digital orders. */
  deliveries?: ApiOrderDelivery[] | null;
  /** Merged, per-agency shipment status history, sorted chronologically. Empty for digital orders. */
  deliveryTimeline?: ApiDeliveryTimelineEntry[];
  /** 2026-10-02 — newest first; `[]` for digital orders. */
  deliveryFeeProposals?: DeliveryFeeProposal[];
  /** 2026-11-27 (team accounts) — one part per collection place. */
  locationParts?: OrderLocationPart[];
  notes?: Array<{
    id: string;
    message: string;
    authorId: string;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

interface ApiTimelineEvent {
  _id: string;
  orderId: string;
  eventType: TimelineEventType;
  oldValue?: string | null;
  newValue?: string | null;
  noteId?: string | null;
  description?: string | null;
  actor: {
    type: string;
    id: string | null;
    name: string | null;
  };
  created_at: string;
}

interface ApiEntitlement {
  id: string;
  orderItemId: string;
  productId: string;
  productTitle: string;
  variantId?: string;
  variantName?: string | null;
  assetId: string;
  assetName: string;
  customerId: string;
  downloadsUsed: number;
  maxDownloads: number | null;
  downloadsRemaining: number | 'unlimited';
  grantedAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastDownloadAt: string | null;
  isActive: boolean;
  isRevoked: boolean;
  isExpired: boolean;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

interface OrdersListResponse {
  success: boolean;
  data: ApiOrderListItem[];
  meta: PaginationMeta;
}

interface OrderDetailResponse {
  success: boolean;
  data: ApiOrderDetail;
}

interface OrderTimelineResponse {
  success: boolean;
  data: ApiTimelineEvent[];
  meta: { total: number; page: number; limit: number; pages: number };
}

interface EntitlementsResponse {
  success: boolean;
  data: ApiEntitlement[];
  meta: { count: number; activeCount: number; revokedCount: number; expiredCount: number };
}

interface UpdateStatusResponse {
  success: boolean;
  data: ApiOrderDetail;
  message: string;
}

interface DispatchOrderResponse {
  success: boolean;
  data: ApiOrderDetail & { dispatchedShipments: number };
  message: string;
}

interface ReassignDeliveryAgencyResponse {
  success: boolean;
  data: ApiOrderDetail;
  message: string;
}

/** One rejected order within a bulk status/dispatch call. */
export interface BulkActionFailure {
  orderId: string;
  code: string;
  reason: string;
  /** e.g. the `COD_AGENCY_LIMIT_EXCEEDED` figures (2026-10-02). */
  details?: Record<string, unknown>;
}

interface BulkStatusResponse {
  success: boolean;
  data: { total: number; succeeded: string[]; failed: BulkActionFailure[] };
  message: string;
}

interface BulkDispatchResponse {
  success: boolean;
  data: {
    total: number;
    succeeded: { orderId: string; dispatchedShipments: number }[];
    failed: BulkActionFailure[];
  };
  message: string;
}

interface AddNoteResponse {
  success: boolean;
  data: { id: string; message: string; authorId: string; createdAt: string };
  message: string;
}

interface RevokeEntitlementResponse {
  success: boolean;
  data: { id: string; revokedAt: string; reason: string; message: string };
  message: string;
}

interface RestoreEntitlementResponse {
  success: boolean;
  data: { id: string; restoredAt: string; reason: string; message: string };
  message: string;
}

// ─── Query Params ──────────────────────────────────────────────────────────────

export interface OrdersQueryParams {
  status?: string;
  paymentStatus?: string;
  paymentMethod?: PaymentMethod;
  orderType?: 'physical' | 'digital';
  /** Scope the list to a single customer (used by the Customers tab). */
  customerId?: string;
  dateFrom?: string;
  dateTo?: string;
  q?: string;
  page?: number;
  limit?: number;
  sortBy?: 'created_at' | 'updated_at' | 'total_amount';
  sortOrder?: 'asc' | 'desc';
}

// ─── Adapters ──────────────────────────────────────────────────────────────────

function adaptPaymentStatus(status: string): Order['paymentStatus'] {
  const valid: Order['paymentStatus'][] = ['pending', 'AWAITING_PAYMENT', 'partially_paid', 'paid', 'disputed', 'failed', 'refunded'];
  return (valid as string[]).includes(status) ? (status as Order['paymentStatus']) : 'pending';
}

function adaptPaymentMethod(method: string): PaymentMethod {
  return method === 'cash_on_delivery' ? 'cash_on_delivery' : 'online';
}

function adaptFulfillmentStatus(status: string): Order['status'] {
  const valid: Order['status'][] = [
    'pending',
    'processing',
    'partially_shipped',
    'shipped',
    'partially_delivered',
    'delivered',
    'fulfilled',
    'cancelled',
    'returned',
  ];
  return (valid as string[]).includes(status) ? (status as Order['status']) : 'pending';
}

/** Adapts the shared per-shipment delivery shape (used for both `items[].delivery` and `deliveries[]`). */
function adaptOrderDelivery(delivery: ApiOrderDelivery): OrderItemDelivery {
  return {
    agencyId: delivery.agencyId,
    agencyName: delivery.agencyName,
    agencyVerified: delivery.agencyVerified === true,
    agencyPhone: delivery.agencyPhone,
    deliveryStatus: delivery.deliveryStatus,
    shipmentId: delivery.shipmentId,
    trackingNumber: delivery.trackingNumber,
    deliveryFee: delivery.deliveryFee ?? null,
    rejection: delivery.rejection
      ? {
          reason: delivery.rejection.reason,
          note: delivery.rejection.note ?? null,
          rejectedAt: delivery.rejection.rejectedAt,
        }
      : null,
    agent: delivery.agent
      ? {
          id: delivery.agent.id,
          name: delivery.agent.name,
          phone: delivery.agent.phone,
          avatarUrl: fileRefUrl(delivery.agent.avatar) ?? undefined,
          verified: delivery.agent.verified === true,
        }
      : null,
    codLimitHold: delivery.codLimitHold ?? null,
    codLimitForce: delivery.codLimitForce ?? null,
  };
}

function adaptDeliveryTimelineEntry(entry: ApiDeliveryTimelineEntry): OrderDeliveryTimelineEntry {
  return {
    shipmentId: entry.shipmentId,
    agencyId: entry.agencyId,
    agencyName: entry.agencyName,
    agencyVerified: entry.agencyVerified === true,
    status: entry.status,
    changedAt: entry.changedAt,
    changedByRole: entry.changedByRole,
  };
}

function adaptDisputeHold(hold?: ApiDisputeHold | null): DisputeHold | undefined {
  if (!hold) return undefined;
  return {
    active: !!hold.active,
    disputedAt: hold.disputed_at ?? null,
    resolvedAt: hold.resolved_at ?? null,
    gatewayDisputeId: hold.gateway_dispute_id ?? null,
    reason: hold.reason ?? null,
  };
}

/**
 * Whether an order is frozen by an open payment dispute and cannot be advanced.
 * Treats an explicit active `dispute_hold` OR a `disputed` payment status as frozen,
 * so the UI stays safe even when a list item omits the full `dispute_hold` object.
 */
export function isOrderFrozen(order: Order): boolean {
  return order.disputeHold?.active === true || order.paymentStatus === 'disputed';
}

/** Absent on an older server → `undefined`, which every reader treats as "one place, nothing to show". */
function adaptLocationParts(parts: OrderLocationPart[] | undefined): OrderLocationPart[] | undefined {
  if (!Array.isArray(parts)) return undefined;
  return parts.map((p) => ({
    ...p,
    id: p.id ?? null,
    implicit: p.implicit === true,
    location: p.location ?? null,
    locations: Array.isArray(p.locations) ? p.locations : [],
    itemIds: Array.isArray(p.itemIds) ? p.itemIds : [],
    reason: p.reason ?? null,
    decidedByUserId: p.decidedByUserId ?? null,
    decidedAt: p.decidedAt ?? null,
    // Missing on a malformed row: assume it is yours, so nothing is wrongly blocked —
    // the server still refuses what is not.
    inScope: p.inScope !== false,
  }));
}

function adaptListItemToOrder(item: ApiOrderListItem): Order {
  return {
    id: item.id,
    orderNumber: item.orderNumber,
    orderType: item.orderType,
    status: adaptFulfillmentStatus(item.fulfillmentStatus),
    paymentStatus: adaptPaymentStatus(item.paymentStatus),
    paymentMethod: adaptPaymentMethod(item.paymentMethod),
    partialPayment: item.partialPayment ?? null,
    disputeHold: adaptDisputeHold(item.dispute_hold),
    codLimitHeld: item.codLimitHeld === true,
    deliveryPayer: item.deliveryPayer ?? null,
    locationParts: adaptLocationParts(item.locationParts),
    fulfillmentStatus: 'unfulfilled',
    total: item.total,
    subtotal: item.subtotal,
    tax: item.tax,
    shipping: item.shipping,
    discount: 0,
    currency: item.currency,
    customer: {
      id: item.customer.id,
      name: item.customer.name,
      email: item.customer.email,
      avatar: fileRefUrl(item.customer.avatar) ?? undefined,
      addresses: [],
      orderCount: 0,
      totalSpent: 0,
    },
    items: Array.from({ length: item.itemCount }, (_, i) => ({
      id: `${item.id}-item-${i}`,
      productId: '',
      name: '',
      sku: '',
      quantity: 1,
      price: 0,
      total: 0,
    })),
    createdAt: item.createdAt,
    updatedAt: item.createdAt,
    tags: [],
    timeline: [],
    riskLevel: 'low',
  };
}

/** Anything we don't know (or an older server's silence) reads as the listed price, which shows no label. */
function adaptPriceSource(source: string | undefined): OrderLinePriceSource {
  return source === 'negotiated' || source === 'repeat' ? source : 'listed';
}

function adaptDetailToOrder(detail: ApiOrderDetail): Order {
  const items: OrderItem[] = detail.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    variantId: item.variantId,
    name: item.variantTitle ? `${item.title} — ${item.variantTitle}` : item.title,
    sku: item.sku,
    quantity: item.quantity,
    price: item.price,
    total: item.subtotal,
    delivery: item.delivery ? adaptOrderDelivery(item.delivery) : undefined,
    priceSource: adaptPriceSource(item.priceSource),
    repeatOfOrderId: item.repeatOfOrderId ?? null,
  }));

  const customer: Customer = {
    id: detail.customer?.id ?? '',
    name: detail.customer?.name ?? '',
    email: detail.customer?.email ?? '',
    phone: detail.customer?.phone,
    avatar: fileRefUrl(detail.customer?.avatar) ?? undefined,
    addresses: [],
    orderCount: detail.customer?.orderCount ?? 0,
    totalSpent: detail.customer?.totalSpent ?? 0,
  };

  if (detail.shippingAddress) {
    const nameParts = (detail.customer?.name ?? '').split(' ');
    const address = {
      id: 'shipping',
      firstName: nameParts[0] ?? '',
      lastName: nameParts.slice(1).join(' '),
      address1: detail.shippingAddress.street,
      city: detail.shippingAddress.city,
      province: detail.shippingAddress.state,
      country: detail.shippingAddress.country,
      zip: '',
    };
    customer.addresses = [address];
    customer.defaultAddress = address;
  }

  return {
    id: detail.id,
    orderNumber: detail.orderNumber,
    orderType: detail.orderType,
    status: adaptFulfillmentStatus(detail.fulfillmentStatus),
    paymentStatus: adaptPaymentStatus(detail.paymentStatus),
    paymentMethod: adaptPaymentMethod(detail.paymentMethod),
    partialPayment: detail.partialPayment ?? null,
    disputeHold: adaptDisputeHold(detail.dispute_hold),
    fulfillmentStatus: 'unfulfilled',
    total: detail.totalAmount,
    subtotal: detail.priceBreakdown.base,
    tax: detail.priceBreakdown.tax,
    shipping: detail.priceBreakdown.shipping,
    vendorBorneDelivery: detail.priceBreakdown.vendorBorneDelivery ?? null,
    deliveryPayer: detail.deliveryPayer ?? null,
    deliveryPayerReason: detail.deliveryPayerReason ?? null,
    discount: detail.priceBreakdown.discount,
    currency: detail.currency,
    customer,
    items,
    // An order can be split across several shipments — one entry per agency/shipment.
    deliveries: detail.deliveries?.map(adaptOrderDelivery) ?? null,
    deliveryTimeline: detail.deliveryTimeline?.map(adaptDeliveryTimelineEntry) ?? [],
    deliveryFeeProposals: detail.deliveryFeeProposals ?? [],
    locationParts: adaptLocationParts(detail.locationParts),
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
    tags: [],
    timeline: [],
    riskLevel: 'low',
  };
}

/** Event type → catalog key. Anything unmapped falls back to the raw type. */
const TIMELINE_EVENT_KEYS: Record<string, TranslationKey> = {
  'order.created': 'orders.timeline.orderCreated',
  'payment.updated': 'orders.timeline.paymentUpdated',
  'delivery.agency_updated': 'orders.timeline.agencyAssigned',
  'note.added': 'orders.timeline.noteAdded',
  'entitlement.revoked': 'orders.timeline.entitlementRevoked',
  'entitlement.restored': 'orders.timeline.entitlementRestored',
  'system.action': 'orders.timeline.systemAction',
};

function adaptTimelineEvent(event: ApiTimelineEvent): OrderTimelineEvent {
  let messageKey: TranslationKey | null;
  let messageParams: Record<string, string> | undefined;

  if (event.eventType === 'fulfillment.updated' && event.oldValue && event.newValue) {
    messageKey = 'orders.timeline.fulfillmentChanged';
    messageParams = { from: event.oldValue, to: event.newValue };
  } else {
    messageKey = TIMELINE_EVENT_KEYS[event.eventType] ?? null;
  }

  return {
    id: event._id,
    // type: 'order_placed',
    type: event.eventType,
    messageKey,
    messageParams,
    messageFallback: event.eventType.replace(/\./g, ' '),
    description: event.description ?? null,
    createdAt: event.created_at,
    actor: event.actor.name ?? tStatic('orders.timeline.systemActor'),
    noteId: event.noteId ?? null,
  };
}

function adaptEntitlement(e: ApiEntitlement): Entitlement {
  return {
    id: e.id,
    orderItemId: e.orderItemId,
    productId: e.productId,
    productTitle: e.productTitle,
    variantId: e.variantId,
    variantName: e.variantName ?? null,
    assetId: e.assetId,
    assetName: e.assetName,
    customerId: e.customerId,
    downloadsUsed: e.downloadsUsed,
    maxDownloads: e.maxDownloads,
    downloadsRemaining: e.downloadsRemaining,
    grantedAt: e.grantedAt,
    expiresAt: e.expiresAt,
    revokedAt: e.revokedAt,
    lastDownloadAt: e.lastDownloadAt,
    isActive: e.isActive,
    isRevoked: e.isRevoked,
    isExpired: e.isExpired,
  };
}

// ─── Service Functions ─────────────────────────────────────────────────────────

export async function fetchOrders(
  params: OrdersQueryParams = {},
): Promise<{ data: Order[]; meta: PaginationMeta }> {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.paymentStatus) query.set('paymentStatus', params.paymentStatus);
  if (params.paymentMethod) query.set('paymentMethod', params.paymentMethod);
  if (params.orderType) query.set('orderType', params.orderType);
  if (params.customerId) query.set('customerId', params.customerId);
  if (params.dateFrom) query.set('dateFrom', params.dateFrom);
  if (params.dateTo) query.set('dateTo', params.dateTo);
  if (params.q) query.set('q', params.q);
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.sortBy) query.set('sortBy', params.sortBy);
  if (params.sortOrder) query.set('sortOrder', params.sortOrder);

  const qs = query.toString();
  const res = await api.get<OrdersListResponse>(`/vendor/orders${qs ? `?${qs}` : ''}`);
  return {
    data: res.data.map(adaptListItemToOrder),
    meta: res.meta,
  };
}

export async function fetchOrderById(id: string): Promise<Order> {
  const detailRes = await api.get<OrderDetailResponse>(`/vendor/orders/${id}`);
  const detail = detailRes.data;

  const [timelineRes, entitlementsRes] = await Promise.all([
    api.get<OrderTimelineResponse>(`/vendor/orders/${id}/timeline`).catch(() => null),
    detail.orderType === 'digital'
      ? api.get<EntitlementsResponse>(`/vendor/orders/${id}/entitlements`).catch(() => null)
      : Promise.resolve(null),
  ]);

  const order = adaptDetailToOrder(detail);
  if (timelineRes) order.timeline = timelineRes.data.map(adaptTimelineEvent);
  if (entitlementsRes) order.entitlements = entitlementsRes.data.map(adaptEntitlement);
  return order;
}

export async function updateOrderStatus(id: string, status: VendorSettableStatus): Promise<Order> {
  const res = await api.patch<UpdateStatusResponse>(`/vendor/orders/${id}/status`, { status });
  void refreshPendingOrdersCount();
  return adaptDetailToOrder(res.data);
}

// ─── Location parts (team accounts, 2026-11-27) ─────────────────────────────────

interface PartAnswerResponse {
  success: boolean;
  data: ApiOrderDetail & { advanced?: boolean };
}

/**
 * Confirm YOUR location's part of an order. When it is the last part and every
 * part is now confirmed, the server moves the order to processing
 * (`advanced: true`). `409 ORDER_PART_ALREADY_DECIDED` when someone answered
 * it first; `404 ORDER_PART_NOT_FOUND` for a part that is not yours.
 */
export async function confirmOrderPart(orderId: string, partId: string): Promise<{ advanced: boolean }> {
  const res = await api.post<PartAnswerResponse>(
    `/vendor/orders/${encodeURIComponent(orderId)}/parts/${encodeURIComponent(partId)}/confirm`,
    {},
  );
  const advanced = res.data?.advanced === true;
  if (advanced) void refreshPendingOrdersCount();
  return { advanced };
}

/** Mark YOUR location's part as one it cannot send (`reason`, 1–500 characters). The order does not move. */
export async function markOrderPartCannotFulfil(orderId: string, partId: string, reason: string): Promise<void> {
  await api.post<PartAnswerResponse>(
    `/vendor/orders/${encodeURIComponent(orderId)}/parts/${encodeURIComponent(partId)}/cannot-fulfil`,
    { reason },
  );
}

/**
 * The vendor's explicit review/approval step before a physical order reaches its
 * delivery agency — advances every `pending` shipment to `assigned`. Harmless no-op
 * if there's nothing pending (already dispatched, or auto-redirect handled it).
 *
 * A COD shipment over a cash limit is refused with `422 COD_AGENCY_LIMIT_EXCEEDED`
 * (nothing dispatched). Send `force: true` only on the vendor's explicit retry.
 */
export async function dispatchOrder(
  id: string,
  options: { force?: boolean } = {},
): Promise<{ order: Order; dispatchedShipments: number; message: string }> {
  const res = await api.post<DispatchOrderResponse>(
    `/vendor/orders/${id}/dispatch`,
    options.force ? { force: true } : undefined,
  );
  const { dispatchedShipments, ...detail } = res.data;
  return { order: adaptDetailToOrder(detail), dispatchedShipments, message: res.message };
}

/**
 * Reassign a single order item to a different delivery agency. Gated against the
 * DESTINATION agency's COD limits — `force: true` moves it anyway.
 */
export async function reassignItemDeliveryAgency(
  orderId: string,
  itemId: string,
  deliveryAgencyId: string,
  options: { force?: boolean } = {},
): Promise<Order> {
  const res = await api.patch<ReassignDeliveryAgencyResponse>(`/vendor/orders/${orderId}/delivery-agency`, {
    itemId,
    deliveryAgencyId,
    ...(options.force ? { force: true } : {}),
  });
  return adaptDetailToOrder(res.data);
}

/** Update the fulfilment status of up to 50 orders in one call. Per-order results — a well-formed request always resolves. */
export async function bulkUpdateOrderStatus(
  orderIds: string[],
  status: VendorSettableStatus,
): Promise<{ total: number; succeeded: string[]; failed: BulkActionFailure[]; message: string }> {
  const res = await api.post<BulkStatusResponse>('/vendor/orders/bulk/status', { orderIds, status });
  void refreshPendingOrdersCount();
  return { ...res.data, message: res.message };
}

/**
 * Dispatch up to 50 reviewed, paid physical orders to their delivery agency in one call.
 *
 * ⚠ `force` applies to EVERY order in the request — resend only the ids that
 * failed with `COD_AGENCY_LIMIT_EXCEEDED`, never the original batch.
 */
export async function bulkDispatchOrders(
  orderIds: string[],
  options: { force?: boolean } = {},
): Promise<{ total: number; succeeded: { orderId: string; dispatchedShipments: number }[]; failed: BulkActionFailure[]; message: string }> {
  const res = await api.post<BulkDispatchResponse>('/vendor/orders/bulk/dispatch', {
    orderIds,
    ...(options.force ? { force: true } : {}),
  });
  return { ...res.data, message: res.message };
}

export async function addNote(orderId: string, message: string): Promise<AddNoteResponse['data']> {
  const res = await api.post<AddNoteResponse>(`/vendor/orders/${orderId}/notes`, { message });
  return res.data;
}

export async function fetchNote(orderId: string, noteId: string): Promise<string> {
  const res = await api.get<{ success: boolean; data: { id: string; orderId: string; message: string; authorId: string; createdAt: string } }>(
    `/vendor/orders/${orderId}/notes/${noteId}`,
  );
  return res.data.message;
}

export async function revokeEntitlement(
  entitlementId: string,
  reason: string,
): Promise<RevokeEntitlementResponse['data']> {
  const res = await api.post<RevokeEntitlementResponse>(
    `/vendor/entitlements/${entitlementId}/revoke`,
    { reason },
  );
  return res.data;
}

export async function restoreEntitlement(
  entitlementId: string,
  reason: string,
): Promise<RestoreEntitlementResponse['data']> {
  const res = await api.post<RestoreEntitlementResponse>(
    `/vendor/entitlements/${entitlementId}/restore`,
    { reason },
  );
  return res.data;
}
