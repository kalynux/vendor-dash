import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { InfoHint } from '@/components/ui/info-hint';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { fetchOrderById, getOrderErrorMessage } from '@/services/orders.service';
import { ApiError } from '@/types/api';
import type { Order, OrderItem } from '@/types';

/**
 * How an order line was priced, shown with its unit price (2026-12-25).
 * Nothing on a line sold at the listed price.
 *
 * ⚠ Read from `priceSource` alone — never worked out from the prices. The words
 * match the "Price type" column of the account statement sellers receive.
 */
export function LinePriceSource({
  item,
  onOpenOrder,
  className,
}: {
  item: OrderItem;
  /** Shows the customer's earlier order in place of this one. */
  onOpenOrder?: (order: Order) => void;
  className?: string;
}) {
  const { t } = useTranslation();

  if (item.priceSource !== 'repeat' && item.priceSource !== 'negotiated') return null;
  const isRepeat = item.priceSource === 'repeat';

  return (
    <div className={cn('flex flex-wrap items-center justify-end gap-x-3 gap-y-1', className)}>
      <span className="inline-flex items-center gap-1">
        <Badge variant="secondary" className="font-medium">
          {t(isRepeat ? 'orders.detail.items.priceSource.repeat' : 'orders.detail.items.priceSource.negotiated')}
        </Badge>
        {isRepeat && (
          <InfoHint label={t('orders.detail.items.priceSource.repeatHintLabel')} align="end">
            {t('orders.detail.items.priceSource.repeatHint')}
          </InfoHint>
        )}
      </span>
      {isRepeat && item.repeatOfOrderId && onOpenOrder && (
        <EarlierOrderLink key={item.repeatOfOrderId} orderId={item.repeatOfOrderId} onOpenOrder={onOpenOrder} />
      )}
    </div>
  );
}

/** Opens the earlier order; removes itself if that order can no longer be found. */
function EarlierOrderLink({ orderId, onOpenOrder }: { orderId: string; onOpenOrder: (order: Order) => void }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [missing, setMissing] = useState(false);

  // The seller may close the order, or open another, before the reply lands.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  if (missing) return null;

  const open = async () => {
    setLoading(true);
    try {
      const earlier = await fetchOrderById(orderId);
      if (mounted.current) onOpenOrder(earlier);
    } catch (err) {
      if (!mounted.current) return;
      if (err instanceof ApiError && err.code === 'ORDER_NOT_FOUND') setMissing(true);
      else toast.error(getOrderErrorMessage(err));
    } finally {
      if (mounted.current) setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={open}
      disabled={loading}
      className="tap-target inline-flex items-center gap-1 rounded-sm text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
    >
      {loading && <Loader2 className="h-3 w-3 animate-spin" />}
      {t('orders.detail.items.priceSource.earlierOrder')}
    </button>
  );
}
