import { useState } from 'react';
import { CheckCircle2, Clock, Globe, Loader2, MapPin, XCircle } from 'lucide-react';
import { toast } from 'sonner';

import { ResponsiveModal } from '@/components/services/ResponsiveModal';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useApiError, useTranslation, type TranslationKey } from '@/i18n';
import {
  coversEveryPart,
  canConfirmPart,
  canDeclinePart,
  explicitParts,
  isOnlinePartDue,
  isPaidConfirmedPart,
  ORDER_PART_REASON_MAX,
} from '@/lib/orderStatus';
import { cn } from '@/lib/utils';
import { confirmOrderPart, markOrderPartCannotFulfil } from '@/services/orders.service';
import { useTeamContext } from '@/team/team-context';
import { ApiError } from '@/types/api';
import type { Order, OrderLocationPart } from '@/types';

/** Answers that mean "what you see is out of date": re-read the order, say it plainly. */
const STALE_CODES: Record<string, TranslationKey> = {
  ORDER_PART_ALREADY_DECIDED: 'orders.parts.alreadyDecided',
  ORDER_PART_NOT_FOUND: 'orders.parts.gone',
};

/**
 * An order's locations — one part per place its items are collected from
 * (team accounts, api-doc/vendor/orders.md § order parts).
 *
 * Only drawn when it says something (`showLocationParts`): a one-place shop sees
 * no change. A member limited to some locations confirms THEIR part here, or
 * says it cannot be sent; the whole-order moves stay with whoever covers every
 * part (the owner or a manager), which the closing line explains.
 *
 * On a paid order the payment confirmed every part, so there is nothing to
 * confirm — but "Can't send" stays on offer while the order is being prepared
 * (2026-12-24). It moves no money: the owner then refunds that part, changes the
 * agency or cancels, with the buttons they already have.
 *
 * After every answer the order is read again (`onChanged`): the last confirmed
 * part moves the order to processing on the server, and a part someone else
 * answered first must show their answer.
 */
export function OrderLocationParts({
  order,
  onChanged,
  className,
}: {
  order: Order;
  onChanged: () => Promise<void> | void;
  className?: string;
}) {
  const { t } = useTranslation();
  const apiError = useApiError();
  const { can } = useTeamContext();
  const [busyPartId, setBusyPartId] = useState<string | null>(null);
  const [declining, setDeclining] = useState<OrderLocationPart | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(false);

  const parts = explicitParts(order);
  const coversAll = coversEveryPart(order);
  const canAnswer = can('orders.manage');
  // A partial-payment order still waiting for its online part must not be
  // prepared: confirming the last part would move it to processing.
  const confirmHidden = isOnlinePartDue(order);
  const anyBlocked = parts.some((part) => part.status === 'cannot_fulfil');

  function handleError(err: unknown) {
    const staleKey = err instanceof ApiError ? STALE_CODES[err.code] : undefined;
    if (staleKey) {
      toast.error(t(staleKey));
      void onChanged();
      return;
    }
    apiError.toast(err, { context: 'order', fallbackKey: 'orders.parts.answerFailed' });
    if (err instanceof ApiError && err.code === 'ORDER_TERMINAL_STATE') void onChanged();
  }

  async function confirm(part: OrderLocationPart) {
    if (!part.id || busyPartId) return;
    setBusyPartId(part.id);
    try {
      const { advanced } = await confirmOrderPart(order.id, part.id);
      toast.success(t(advanced ? 'orders.parts.confirmedAll' : 'orders.parts.confirmedMine'));
      await onChanged();
    } catch (err) {
      handleError(err);
    } finally {
      setBusyPartId(null);
    }
  }

  async function submitDecline() {
    const part = declining;
    const text = reason.trim();
    if (!part?.id) return;
    if (!text) {
      setReasonError(true);
      return;
    }
    setBusyPartId(part.id);
    try {
      await markOrderPartCannotFulfil(order.id, part.id, text);
      toast.success(t('orders.parts.declined'));
      setDeclining(null);
      await onChanged();
    } catch (err) {
      setDeclining(null);
      handleError(err);
    } finally {
      setBusyPartId(null);
    }
  }

  function openDecline(part: OrderLocationPart) {
    setReason('');
    setReasonError(false);
    setDeclining(part);
  }

  function placeName(part: OrderLocationPart): string {
    if (!part.location) return t('orders.parts.online');
    return part.location.label?.trim() || t('orders.parts.placeGone');
  }

  return (
    <section className={cn('space-y-3', className)} aria-labelledby="order-parts-title">
      <h3 id="order-parts-title" className="text-sm font-medium">
        {t('orders.parts.title')}
      </h3>

      <ul className="divide-y rounded-lg border">
        {parts.map((part, index) => {
          const showConfirm = canAnswer && !confirmHidden && canConfirmPart(order, part);
          const showDecline = canAnswer && canDeclinePart(order, part);
          const busy = busyPartId !== null && busyPartId === part.id;
          return (
            <li key={part.id ?? index} className="space-y-2 px-3 py-3">
              <div className="flex items-start gap-3">
                {part.location ? (
                  <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                ) : (
                  <Globe className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {placeName(part)}
                    {!coversAll && part.inScope && (
                      <span className="font-normal text-muted-foreground"> · {t('orders.parts.yours')}</span>
                    )}
                  </p>
                  <PartStatus part={part} />
                </div>
              </div>
              {(showConfirm || showDecline) && (
                <div className="flex flex-wrap gap-2 pl-7">
                  {showConfirm && (
                    <Button
                      size="sm"
                      className="gap-2 max-sm:h-10 max-sm:flex-1"
                      disabled={busyPartId !== null}
                      onClick={() => void confirm(part)}
                    >
                      {busy ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                      {t('orders.parts.confirmAction')}
                    </Button>
                  )}
                  {showDecline && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="max-sm:h-10 max-sm:flex-1"
                      disabled={busyPartId !== null}
                      onClick={() => openDecline(part)}
                    >
                      {t('orders.parts.declineAction')}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {!coversAll ? (
        <p className="text-sm text-muted-foreground">{t('orders.parts.notAllYours')}</p>
      ) : anyBlocked ? (
        <p className="text-sm text-muted-foreground">
          {t(order.status === 'processing' ? 'orders.parts.blockedOwnerPaid' : 'orders.parts.blockedOwner')}
        </p>
      ) : null}

      <ResponsiveModal
        open={declining !== null}
        onOpenChange={(open) => {
          if (!open) setDeclining(null);
        }}
        disableClose={busyPartId !== null}
        title={t('orders.parts.declineTitle')}
        description={
          declining
            ? t(isPaidConfirmedPart(order, declining) ? 'orders.parts.declineBodyPaid' : 'orders.parts.declineBody', {
                place: placeName(declining),
              })
            : undefined
        }
        mobileClassName="h-auto max-h-[92dvh]"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeclining(null)} disabled={busyPartId !== null}>
              {t('common.actions.cancel')}
            </Button>
            <Button onClick={() => void submitDecline()} disabled={busyPartId !== null} className="gap-2">
              {busyPartId !== null && <Loader2 className="size-4 animate-spin" />}
              {t('orders.parts.declineSubmit')}
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="order-part-reason">{t('orders.parts.reasonLabel')}</Label>
            <span className="text-xs tabular-nums text-muted-foreground">
              {reason.length}/{ORDER_PART_REASON_MAX}
            </span>
          </div>
          <Textarea
            id="order-part-reason"
            value={reason}
            maxLength={ORDER_PART_REASON_MAX}
            rows={4}
            aria-invalid={reasonError}
            placeholder={t('orders.parts.reasonPlaceholder')}
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonError) setReasonError(false);
            }}
          />
          {reasonError && <p className="text-sm text-destructive">{t('orders.parts.reasonRequired')}</p>}
        </div>
      </ResponsiveModal>
    </section>
  );
}

function PartStatus({ part }: { part: OrderLocationPart }) {
  const { t } = useTranslation();
  if (part.status === 'confirmed') {
    return (
      <p className="mt-0.5 flex items-center gap-1 text-sm text-emerald-700">
        <CheckCircle2 className="size-3.5" />
        {t('orders.parts.status.confirmed')}
      </p>
    );
  }
  if (part.status === 'cannot_fulfil') {
    return (
      <div className="mt-0.5 text-sm">
        <p className="flex items-center gap-1 text-orange-700">
          <XCircle className="size-3.5" />
          {t('orders.parts.status.cannotFulfil')}
        </p>
        {part.reason && <p className="mt-0.5 break-words text-muted-foreground">{part.reason}</p>}
      </div>
    );
  }
  return (
    <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
      <Clock className="size-3.5" />
      {t('orders.parts.status.pending')}
    </p>
  );
}
