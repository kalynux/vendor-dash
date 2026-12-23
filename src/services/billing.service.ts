import { api } from './api';
import type {
  PricingPlan,
  CurrentPlanData,
  CreditPack,
  BillingSettings,
  TopupInitPayload,
  PlanPurchasePayload,
  PaymentAuthorizeResult,
  PaymentInitResult,
  PaymentOption,
  PaymentOptionsResponse,
  PaymentStatus,
  PlansResponse,
  CurrentPlanResponse,
  CreditBalanceResponse,
  CreditPacksResponse,
  TopupInitResponse,
  TopupVerifyResponse,
  TopupAuthorizeResponse,
  PlanPurchaseInitResponse,
  PlanPurchaseVerifyResponse,
  PlanPurchaseAuthorizeResponse,
  BillingSettingsResponse,
} from '@/types/billing.types';

const BASE = '/vendor';

// Docs document `_id`, but the live API may return `id`. Normalize so the rest
// of the app can rely on `_id` being present.
function normalizeId<T extends { _id?: string; id?: string }>(item: T): T {
  return { ...item, _id: item._id ?? item.id ?? '' };
}

/**
 * One spelling for the two service-listing plan fields. The doc names them
 * `vendorKind` / `maxActiveListings` (the public DTO), but `/vendor/plans`
 * returns the raw plan documents, which carry `vendor_kind` /
 * `max_active_listings` — verified in jovi-mall source, 2026-11-08.
 */
export function normalizePlan(plan: PricingPlan): PricingPlan {
  return {
    ...normalizeId(plan),
    vendorKind: plan.vendorKind ?? plan.vendor_kind ?? null,
    maxActiveListings: plan.maxActiveListings ?? plan.max_active_listings ?? null,
    maxTeamMembers: plan.maxTeamMembers ?? plan.max_team_members ?? null,
  };
}

/** A plan's kind; an old plan with none is a seller plan. */
export function planKind(plan: PricingPlan): 'seller' | 'provider' {
  return (plan.vendorKind ?? plan.vendor_kind) === 'provider' ? 'provider' : 'seller';
}

// ─── Plans ──────────────────────────────────────────────────────────────────────

/**
 * The plans the vendor can buy. The server already lists only ACTIVE plans of
 * this vendor's kind; the filter repeats that rule here so an archived plan
 * can never be offered, whatever the reply holds.
 */
export async function fetchPlans(): Promise<PricingPlan[]> {
  const res = await api.get<PlansResponse>(`${BASE}/plans`);
  return res.data.filter((plan) => plan.is_active !== false).map(normalizePlan);
}

export async function fetchCurrentPlan(): Promise<CurrentPlanData> {
  const res = await api.get<CurrentPlanResponse>(`${BASE}/plan`);
  const data = res.data;
  return {
    ...data,
    active: data.active ? { ...data.active, plan: normalizePlan(data.active.plan) } : data.active,
    pending: data.pending ? { ...data.pending, plan: normalizePlan(data.pending.plan) } : null,
  };
}

// Purchase/top-up/ledger histories now live in the unified transactions feed —
// see transactions.service.ts (`GET /vendor/transactions`). The old `/plan-purchases`,
// `/credits/ledger` and `/credits/topups` list endpoints were removed by the backend.

// ─── Credit wallet ────────────────────────────────────────────────────────────

export async function fetchCreditBalance(): Promise<number> {
  const res = await api.get<CreditBalanceResponse>(`${BASE}/credits`);
  return res.data.balance;
}

export async function fetchCreditPacks(): Promise<CreditPack[]> {
  const res = await api.get<CreditPacksResponse>(`${BASE}/credits/packs`);
  return res.data;
}

// ─── Billing settings ───────────────────────────────────────────────────────────

export async function fetchBillingSettings(): Promise<BillingSettings> {
  const res = await api.get<BillingSettingsResponse>(`${BASE}/settings`);
  return res.data;
}

export async function updateBillingSettings(
  notifyDaysBeforeExpiry: number,
): Promise<BillingSettings> {
  const res = await api.patch<BillingSettingsResponse>(`${BASE}/settings`, {
    notifyDaysBeforeExpiry,
  });
  return res.data;
}

// ─── What can be paid with ──────────────────────────────────────────────────────

/**
 * The providers that can be charged right now, in the order to show them.
 *
 * Asked every time the payment dialog opens (the answer is `no-store`): an
 * administrator can switch a provider off, or switch the company behind it,
 * with no release. An empty list is a valid answer — online payment is off —
 * not an error. Standard envelope, unlike the flat `/payments/*` charge routes.
 */
export async function fetchPaymentOptions(): Promise<PaymentOption[]> {
  const res = await api.get<PaymentOptionsResponse>('/payments/options');
  return res.data.providers ?? [];
}

// ─── Payment flows ──────────────────────────────────────────────────────────────
// Both top-up and plan purchase share an identical initiate→poll-verify lifecycle.
// These wrappers normalize the two endpoints to a single { id, status, instructions }
// shape so PaymentDialog can drive either without knowing which it is.

export async function initiateTopup(payload: TopupInitPayload): Promise<PaymentInitResult> {
  const res = await api.post<TopupInitResponse>(`${BASE}/credits/topups`, payload);
  const topup = normalizeId(res.data.topup);
  return {
    id: topup._id,
    status: topup.status,
    instructions: res.data.instructions,
    provider: res.data.provider,
  };
}

/**
 * Relay the SMS code for a top-up whose initiate answered
 * `instructions.requiresOtp` (with no `ussdCode`).
 *
 * 🔴 **NOT `POST /payments/:transactionId/authorize`.** That route is for order,
 * cart and booking payments: it resolves its argument with `PaymentTransaction`,
 * and a billing row deliberately creates none — so it answers `404
 * PAYMENT_TRANSACTION_NOT_FOUND` for everything on this surface. Billing's own
 * OTP relay is owner-scoped and sits beside the `/verify` we already poll.
 *
 * 🔴 **A 200 does not mean paid.** The returned `status` is still `pending`;
 * the wallet is credited by the callback or by `/verify`, never by this call.
 */
export async function authorizeTopup(
  id: string,
  code: string,
): Promise<PaymentAuthorizeResult> {
  const res = await api.post<TopupAuthorizeResponse>(`${BASE}/credits/topups/${id}/authorize`, {
    code,
  });
  return { status: res.data.topup.status, instructions: res.data.instructions };
}

export async function verifyTopup(id: string): Promise<{ status: PaymentStatus }> {
  const res = await api.post<TopupVerifyResponse>(`${BASE}/credits/topups/${id}/verify`);
  return { status: res.data.status };
}

export async function initiatePlanPurchase(
  planId: string,
  payload: PlanPurchasePayload,
): Promise<PaymentInitResult> {
  const res = await api.post<PlanPurchaseInitResponse>(`${BASE}/plans/${planId}/purchase`, payload);
  const purchase = normalizeId(res.data.purchase);
  return {
    id: purchase._id,
    status: purchase.status,
    instructions: res.data.instructions,
    provider: res.data.provider,
  };
}

/**
 * Relay the SMS code for a plan purchase. The top-up twin above carries the two
 * things worth knowing: this is not the `/payments/*` authorize route, and a
 * 200 leaves the row `pending` — carry on to the verify poll.
 */
export async function authorizePlanPurchase(
  id: string,
  code: string,
): Promise<PaymentAuthorizeResult> {
  const res = await api.post<PlanPurchaseAuthorizeResponse>(
    `${BASE}/plan-purchases/${id}/authorize`,
    { code },
  );
  return { status: res.data.purchase.status, instructions: res.data.instructions };
}

export async function verifyPlanPurchase(id: string): Promise<{ status: PaymentStatus }> {
  const res = await api.post<PlanPurchaseVerifyResponse>(`${BASE}/plan-purchases/${id}/verify`);
  return { status: res.data.purchase.status };
}
