'use client';

/* eslint-disable @next/next/no-img-element */

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Order, Seat } from '@/types';
import { ImageUploadUtils } from '@/lib/uploadUtils';

type OrderWithRelations = Order & {
  ticketToken?: string | null;
  screening?: {
    startTime: string | Date;
    screenNumber?: number;
  } | null;
  movie?: {
    title?: string;
    posterUrl?: string;
  } | null;
  cinema?: {
    name?: string;
    address?: string;
  } | null;
};

const statusText: Record<Order['status'], string> = {
  pending: '待支付',
  paid: '已支付',
  ticket_collected: '已取票',
  cancelled: '已退票',
  refunded: '已退票',
  completed: '已完成',
};

const statusClass: Record<Order['status'], string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  paid: 'bg-blue-100 text-blue-800',
  ticket_collected: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
  refunded: 'bg-red-100 text-red-800',
  completed: 'bg-gray-100 text-gray-800',
};

const formatDateTime = (value?: string | Date): string => {
  if (!value) {
    return '未知时间';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '未知时间';
  }
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

const formatSeats = (seats: Seat[]): string => {
  if (!Array.isArray(seats) || seats.length === 0) {
    return '暂无座位信息';
  }
  return seats.map((seat) => `${seat.row}${seat.number}座`).join('、');
};

const getTicketDetailPath = (ticketToken: string): string =>
  `/tickets/${encodeURIComponent(ticketToken)}`;

const getTicketQrPath = (ticketToken: string): string =>
  `/api/tickets/${encodeURIComponent(ticketToken)}/qr`;

function OrdersContent() {
  const { user, loading: authLoading, updateUser, refreshUserInfo } = useAuth();
  const [orders, setOrders] = useState<OrderWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrders, setExpandedOrders] = useState<Set<string>>(new Set());
  const [refundingId, setRefundingId] = useState<string | null>(null);

  const router = useRouter();
  const searchParams = useSearchParams();

  const fetchOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/orders');
      if (!response.ok) {
        throw new Error(`请求失败: ${response.status}`);
      }
      const data = await response.json();
      setOrders(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('获取订单失败:', error);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!user) {
      router.push('/login?redirect=/orders');
      return;
    }

    void fetchOrders();
  }, [authLoading, fetchOrders, router, user]);

  useEffect(() => {
    const expandOrderId = searchParams.get('expand');
    if (!expandOrderId) {
      return;
    }

    setExpandedOrders((prev) => {
      const next = new Set(prev);
      next.add(expandOrderId);
      return next;
    });

    const url = new URL(window.location.href);
    url.searchParams.delete('expand');
    window.history.replaceState({}, '', url.toString());
  }, [searchParams, orders.length]);

  const sortedOrders = useMemo(
    () => [...orders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [orders]
  );

  const toggleOrderExpansion = (orderId: string) => {
    setExpandedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  const handleRefund = useCallback(
    async (orderId: string) => {
      if (refundingId) {
        return;
      }

      setRefundingId(orderId);
      try {
        const feeResponse = await fetch(`/api/orders/${orderId}/refund-fee`);
        if (!feeResponse.ok) {
          const errorData = await feeResponse.json();
          throw new Error(errorData.error || '无法获取退票信息');
        }

        const feeInfo = (await feeResponse.json()) as {
          originalAmount: number;
          refundFee: number;
          refundFeeDescription: string;
          actualRefund: number;
        };

        const confirmMessage = [
          '确定要退票吗？',
          '',
          `订单金额：¥${feeInfo.originalAmount}`,
          `手续费：¥${feeInfo.refundFee}`,
          `实际退款：¥${feeInfo.actualRefund}`,
          feeInfo.refundFeeDescription,
          '',
          '退款将退回到余额中。',
        ].join('\n');

        if (!window.confirm(confirmMessage)) {
          return;
        }

        const refundResponse = await fetch(`/api/orders/${orderId}/refund`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'customer_request' }),
        });

        if (!refundResponse.ok) {
          const errorData = await refundResponse.json();
          throw new Error(errorData.error || '退票失败');
        }

        const result = await refundResponse.json();
        if (result.user && updateUser) {
          updateUser(result.user);
        } else {
          await refreshUserInfo();
        }

        alert('退票成功，退款已退回余额。');
        await fetchOrders();
      } catch (error) {
        console.error('退票失败:', error);
        alert(error instanceof Error ? error.message : '退票失败，请稍后重试');
      } finally {
        setRefundingId(null);
      }
    },
    [fetchOrders, refreshUserInfo, refundingId, updateUser]
  );

  if (authLoading || loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">我的订单</h1>

      {sortedOrders.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">暂无订单</h3>
          <p className="text-gray-600 mb-4">你还没有购买过电影票。</p>
          <button
            type="button"
            onClick={() => router.push('/')}
            className="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700"
          >
            去选票
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {sortedOrders.map((order) => (
            <div key={order.id} className="bg-white rounded-lg shadow border border-gray-100">
              <div className="p-4 md:p-5">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded overflow-hidden bg-gray-100 flex-shrink-0">
                      <img
                        src={ImageUploadUtils.getImageUrlWithTimestamp(order.movie?.posterUrl || '')}
                        alt={order.movie?.title || '电影海报'}
                        className="w-full h-full object-cover"
                        onError={(event) => {
                          event.currentTarget.src = '/poster_1_1766653241303_originpost.webp';
                        }}
                      />
                    </div>
                    <div>
                      <div className="text-sm text-gray-500">订单号：{order.id}</div>
                      <div className="font-semibold text-gray-900">{order.movie?.title || '未知电影'}</div>
                      <div className="text-sm text-gray-600">{order.cinema?.name || '未知影院'}</div>
                    </div>
                  </div>

                  <div className="text-sm text-gray-600 md:text-right">
                    <div>{formatDateTime(order.screening?.startTime)}</div>
                    <div>{order.screening?.screenNumber || '-'}号厅</div>
                    <div className="font-semibold text-gray-900 mt-1">¥{order.totalPrice}</div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span
                    className={`px-2 py-1 text-xs font-semibold rounded-full ${
                      statusClass[order.status] || 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {statusText[order.status] || '未知状态'}
                  </span>

                  <button
                    type="button"
                    onClick={() => toggleOrderExpansion(order.id)}
                    className="text-indigo-600 hover:text-indigo-800 text-sm font-medium"
                  >
                    {expandedOrders.has(order.id) ? '收起详情' : '查看详情'}
                  </button>

                  {order.status === 'paid' && (
                    <button
                      type="button"
                      onClick={() => void handleRefund(order.id)}
                      disabled={refundingId === order.id}
                      className="text-red-600 hover:text-red-800 text-sm font-medium disabled:text-gray-400"
                    >
                      {refundingId === order.id ? '退票中...' : '申请退票'}
                    </button>
                  )}
                </div>

                {expandedOrders.has(order.id) && (
                  <div className="mt-4 pt-4 border-t border-gray-100 text-sm text-gray-700 space-y-2">
                    <div>观影时间：{formatDateTime(order.screening?.startTime)}</div>
                    <div>影厅：{order.screening?.screenNumber || '-'}号厅</div>
                    <div>座位：{formatSeats(order.seats || [])}</div>
                    <div>创建时间：{formatDateTime(order.createdAt)}</div>
                    <div>更新时间：{formatDateTime(order.updatedAt)}</div>
                    {(order.status === 'refunded' || order.status === 'cancelled') && (
                      <>
                        <div>退款原因：{order.refundReason || '用户申请'}</div>
                        <div>
                          退款金额：¥
                          {order.refundFee && order.refundFee > 0
                            ? order.totalPrice - order.refundFee
                            : order.totalPrice}
                        </div>
                      </>
                    )}

                    {order.ticketToken && (
                      <div className="mt-4 rounded-lg border border-purple-200 bg-purple-50 p-4">
                        <h4 className="text-sm font-semibold text-[#392f59]">取票二维码</h4>
                        <p className="mt-1 text-xs text-gray-600">
                          到影院检票/取票时，出示此二维码扫码即可查看本订单票务信息。
                        </p>
                        <div className="mt-3 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                          <img
                            src={getTicketQrPath(order.ticketToken)}
                            alt={`订单 ${order.id} 的取票二维码`}
                            className="h-40 w-40 rounded border border-purple-200 bg-white p-1"
                          />
                          <div className="space-y-2">
                            <a
                              href={getTicketDetailPath(order.ticketToken)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex rounded-md bg-[#392f59] px-3 py-2 text-xs font-semibold text-white hover:bg-[#4a3f6b]"
                            >
                              打开电子票详情
                            </a>
                            <p className="text-xs text-gray-600">
                              如需跨设备扫码，请确保当前站点地址可被扫码设备访问。
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center min-h-screen">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}
