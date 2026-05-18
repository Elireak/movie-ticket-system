'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Order, User } from '@/types';

type TicketConsumePanelProps = {
  token: string;
  orderId: string;
  initialOrderStatus: Order['status'];
  autoConsume: boolean;
};

type ConsumeApiPayload = {
  consumed?: boolean;
  alreadyConsumed?: boolean;
  message?: string;
  error?: string;
};

const isCinemaOperator = (role?: User['role']) =>
  role === 'cinema' || role === 'admin';

const canConsumeStatus = (status: Order['status']) => status === 'paid';

export default function TicketConsumePanel({
  token,
  orderId,
  initialOrderStatus,
  autoConsume,
}: TicketConsumePanelProps) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const autoTriedRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [localStatus, setLocalStatus] = useState<Order['status']>(initialOrderStatus);
  const [resultText, setResultText] = useState('');
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    setLocalStatus(initialOrderStatus);
  }, [initialOrderStatus]);

  const userCanConsume = useMemo(
    () => isCinemaOperator(user?.role),
    [user?.role]
  );

  const consumeTicket = useCallback(
    async (source: 'auto' | 'manual') => {
      if (submitting) {
        return;
      }

      setSubmitting(true);
      setErrorText('');

      try {
        const response = await fetch(`/api/tickets/${encodeURIComponent(token)}/consume`, {
          method: 'POST',
        });
        const payload = (await response.json().catch(() => ({}))) as ConsumeApiPayload;

        if (!response.ok) {
          setErrorText(payload.error || '核销失败，请稍后重试');
          return;
        }

        if (payload.consumed || payload.alreadyConsumed) {
          setLocalStatus('ticket_collected');
          setResultText(
            payload.message || (payload.alreadyConsumed ? '该票已核销' : '核销成功')
          );
          router.refresh();
          return;
        }

        if (source === 'auto') {
          setResultText(payload.message || '已完成自动核销');
        } else {
          setResultText(payload.message || '操作已完成');
        }
      } catch (error) {
        console.error('核销失败:', error);
        setErrorText('核销失败，请检查网络后重试');
      } finally {
        setSubmitting(false);
      }
    },
    [router, submitting, token]
  );

  useEffect(() => {
    if (autoTriedRef.current) {
      return;
    }
    if (!autoConsume || loading || !userCanConsume) {
      return;
    }
    if (!canConsumeStatus(localStatus)) {
      return;
    }

    autoTriedRef.current = true;
    void consumeTicket('auto');
  }, [autoConsume, consumeTicket, loading, localStatus, userCanConsume]);

  if (loading) {
    return (
      <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
        正在检查核销权限...
      </div>
    );
  }

  if (!userCanConsume) {
    return (
      <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700">
        当前仅支持影院账号/管理员扫码核销。普通用户扫码可查看票务信息，但不会触发核销。
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-lg border border-purple-200 bg-purple-50 p-4">
      <h3 className="text-sm font-semibold text-[#392f59]">影院核销</h3>
      <p className="mt-1 text-xs text-gray-600">订单号：{orderId}</p>
      <p className="mt-1 text-xs text-gray-600">
        当前状态：{localStatus === 'ticket_collected' ? '已核销' : '待核销'}
      </p>

      {resultText && <p className="mt-2 text-sm text-green-700">{resultText}</p>}
      {errorText && <p className="mt-2 text-sm text-red-600">{errorText}</p>}

      <div className="mt-3">
        <button
          type="button"
          onClick={() => {
            void consumeTicket('manual');
          }}
          disabled={submitting || !canConsumeStatus(localStatus)}
          className="inline-flex rounded-md bg-[#392f59] px-3 py-2 text-xs font-semibold text-white hover:bg-[#4a3f6b] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? '核销中...' : canConsumeStatus(localStatus) ? '立即核销' : '不可核销'}
        </button>
      </div>
    </div>
  );
}
