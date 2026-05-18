'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Movie, Screening, Seat } from '@/types';
import { useAuth } from '@/contexts/AuthContext';

type ScreeningPayload = {
  screening: Screening | null;
  movie: Movie | null;
  seats: Seat[];
};

const seatLayouts = [
  { rows: 5, seatsPerRow: 8, total: 40 },
  { rows: 6, seatsPerRow: 8, total: 48 },
  { rows: 6, seatsPerRow: 9, total: 54 },
  { rows: 6, seatsPerRow: 10, total: 60 },
  { rows: 7, seatsPerRow: 10, total: 70 },
  { rows: 8, seatsPerRow: 10, total: 80 },
  { rows: 9, seatsPerRow: 10, total: 90 },
  { rows: 10, seatsPerRow: 10, total: 100 },
  { rows: 12, seatsPerRow: 12, total: 144 },
];

function getLayoutByTotalSeats(totalSeats: number) {
  return seatLayouts.find((item) => totalSeats <= item.total) || seatLayouts[seatLayouts.length - 1];
}

function BookingContent() {
  const [screening, setScreening] = useState<Screening | null>(null);
  const [movie, setMovie] = useState<Movie | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<Seat[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const { user, updateUser, refreshUserInfo } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const screeningId = searchParams.get('screeningId');

  const fetchScreeningData = useCallback(async () => {
    if (!screeningId) {
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`/api/screenings/${screeningId}?screeningId=${screeningId}`);
      if (!response.ok) {
        throw new Error(`请求失败：${response.status}`);
      }

      const data = (await response.json()) as ScreeningPayload;
      if (data.screening?.status === 'cancelled') {
        alert('该场次已取消，请选择其他场次');
        router.back();
        return;
      }

      setScreening(data.screening || null);
      setMovie(data.movie || null);
      setSeats(Array.isArray(data.seats) ? data.seats : []);
    } catch (error) {
      console.error('获取场次信息失败:', error);
      setScreening(null);
      setMovie(null);
      setSeats([]);
    } finally {
      setLoading(false);
    }
  }, [router, screeningId]);

  useEffect(() => {
    if (!user) {
      router.push('/login');
      return;
    }

    void fetchScreeningData();
  }, [fetchScreeningData, router, user]);

  const seatMap = useMemo(() => {
    if (!screening) {
      return { rows: [] as string[], seatsByRow: {} as Record<string, Seat[]>, layout: null };
    }

    const layout = getLayoutByTotalSeats(screening.totalSeats);
    const existing = seats.reduce<Record<string, Seat>>((acc, seat) => {
      acc[seat.id] = seat;
      return acc;
    }, {});

    const seatsByRow: Record<string, Seat[]> = {};
    let remaining = Math.min(screening.totalSeats, layout.total);

    for (let rowIndex = 1; rowIndex <= layout.rows && remaining > 0; rowIndex += 1) {
      const rowName = String.fromCharCode(64 + rowIndex);
      const count = Math.min(layout.seatsPerRow, remaining);

      seatsByRow[rowName] = [];
      for (let seatNumber = 1; seatNumber <= count; seatNumber += 1) {
        const id = `${screening.cinemaId}-${screening.screenNumber}-${rowName}-${seatNumber}`;
        const preset = existing[id];
        seatsByRow[rowName].push({
          id,
          cinemaId: screening.cinemaId,
          screenNumber: screening.screenNumber,
          row: rowName,
          number: seatNumber,
          type: rowIndex <= 2 ? 'vip' : 'regular',
          status: preset?.status || 'available',
        });
      }

      remaining -= count;
    }

    return {
      rows: Object.keys(seatsByRow),
      seatsByRow,
      layout,
    };
  }, [screening, seats]);

  const toggleSeat = (seat: Seat) => {
    if (seat.status === 'occupied' || seat.status === 'maintenance') {
      return;
    }

    const exists = selectedSeats.some((item) => item.id === seat.id);
    if (exists) {
      setSelectedSeats((prev) => prev.filter((item) => item.id !== seat.id));
      return;
    }

    if (selectedSeats.length >= 4) {
      alert('最多只能选择 4 个座位');
      return;
    }

    setSelectedSeats((prev) => [...prev, seat]);
  };

  const calculateTotalPrice = useCallback(() => {
    if (!screening) {
      return 0;
    }

    return selectedSeats.reduce((total, seat) => {
      const price = seat.type === 'vip' ? screening.price * 1.5 : screening.price;
      return total + price;
    }, 0);
  }, [screening, selectedSeats]);

  const getSeatClass = (seat: Seat) => {
    if (seat.status === 'occupied' || seat.status === 'maintenance') {
      return 'bg-gray-400 cursor-not-allowed text-gray-600';
    }
    if (selectedSeats.some((item) => item.id === seat.id)) {
      return 'bg-red-600 text-white';
    }
    if (seat.type === 'vip') {
      return 'bg-yellow-200 hover:bg-yellow-300 text-black';
    }
    return 'bg-green-200 hover:bg-green-300 text-black';
  };

  const handleBooking = async () => {
    if (!screening || !user) {
      return;
    }

    if (selectedSeats.length === 0) {
      alert('请先选择座位');
      return;
    }

    const totalPrice = calculateTotalPrice();
    if ((user.balance || 0) < totalPrice) {
      alert('余额不足，请先充值');
      router.push('/profile');
      return;
    }

    setProcessing(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          screeningId: screening.id,
          seats: selectedSeats,
          totalPrice,
        }),
      });

      const payload = await response.json();
      if (response.ok) {
        alert(`购票成功，订单号：${payload.order.id}`);
        if (payload.user && updateUser) {
          updateUser(payload.user);
        } else {
          await refreshUserInfo();
        }
        router.push('/orders');
        return;
      }

      if (response.status === 409) {
        alert('座位已被占用，请重新选择');
        await fetchScreeningData();
        setSelectedSeats([]);
        return;
      }

      if (payload.error === '余额不足') {
        alert('余额不足，请先充值');
        router.push('/profile');
        return;
      }

      alert(`购票失败：${payload.error || '请稍后重试'}`);
    } catch (error) {
      console.error('购票失败:', error);
      alert('购票失败，请稍后重试');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  if (!screening) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">场次不存在</h1>
          <button onClick={() => router.back()} className="text-red-600 hover:text-red-500">
            返回上一页
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="bg-white rounded-lg shadow-lg p-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">选择座位</h1>

        <div className="bg-gray-50 rounded-lg p-4 mb-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <span className="text-sm font-medium text-gray-700">电影</span>
              <p className="font-semibold text-lg text-black">{movie?.title || '加载中...'}</p>
            </div>
            <div>
              <span className="text-sm font-medium text-gray-700">时间</span>
              <p className="font-semibold text-lg text-black">{new Date(screening.startTime).toLocaleString('zh-CN')}</p>
            </div>
            <div>
              <span className="text-sm font-medium text-gray-700">影厅</span>
              <p className="font-semibold text-lg text-black">{screening.screenNumber}号厅</p>
            </div>
            <div>
              <span className="text-sm font-medium text-gray-700">基础票价</span>
              <p className="font-semibold text-lg text-red-600">¥{screening.price}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-4 mb-6 text-sm text-gray-700">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-green-200 border border-gray-300"></div>
            可选
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-red-600 border border-gray-300"></div>
            已选
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-gray-400 border border-gray-300"></div>
            不可选
          </div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-yellow-200 border border-gray-300"></div>
            VIP
          </div>
        </div>

        <div className="mb-6 text-center">
          <div className="inline-block bg-gray-800 text-white px-8 py-2 rounded text-lg font-bold">银幕</div>
          {seatMap.layout && (
            <p className="text-sm text-gray-500 mt-3">
              影厅布局：{seatMap.layout.rows} 行 x {seatMap.layout.seatsPerRow} 列（前 2 排为 VIP）
            </p>
          )}
        </div>

        <div className="mb-8 flex justify-center overflow-x-auto">
          <div className="inline-block min-w-[480px]">
            {seatMap.rows.map((rowName) => {
              const rowSeats = seatMap.seatsByRow[rowName] || [];
              const compact = rowSeats.length > 10;
              return (
                <div key={rowName} className="flex items-center mb-2 justify-center">
                  <div className="w-8 text-center font-bold text-black mr-4">{rowName}</div>
                  <div className={`flex ${compact ? 'gap-1' : 'gap-2'}`}>
                    {rowSeats.map((seat) => (
                      <button
                        key={seat.id}
                        type="button"
                        onClick={() => toggleSeat(seat)}
                        disabled={seat.status === 'occupied' || seat.status === 'maintenance'}
                        className={`border border-gray-300 rounded text-xs font-bold transition ${
                          compact ? 'w-7 h-7' : 'w-8 h-8'
                        } ${getSeatClass(seat)}`}
                      >
                        {seat.number}
                      </button>
                    ))}
                  </div>
                  <div className="w-8 text-center font-bold text-black ml-4">{rowName}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t pt-6">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-4">
            <div>
              <h3 className="font-bold text-lg text-black mb-2">已选座位</h3>
              {selectedSeats.length > 0 ? (
                <div className="space-y-1">
                  {selectedSeats.map((seat) => (
                    <div key={seat.id} className="text-base font-medium text-black">
                      {seat.row}排{seat.number}座
                      {seat.type === 'vip' && <span className="ml-2 text-yellow-600 font-semibold">(VIP)</span>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-base font-medium text-gray-500">尚未选择座位</p>
              )}

              <div className="mt-3 p-3 bg-gray-50 rounded">
                <div className="text-sm font-medium text-black">账户余额</div>
                <div
                  className={`text-lg font-bold ${(user?.balance || 0) < calculateTotalPrice() ? 'text-red-600' : 'text-green-600'}`}
                >
                  ¥{(user?.balance || 0).toFixed(2)}
                </div>
              </div>
            </div>

            <div className="text-right">
              <div className="text-sm font-medium text-black mb-2">总计</div>
              <div className="text-2xl font-bold text-red-600">¥{calculateTotalPrice().toFixed(2)}</div>
              <div className="text-sm text-gray-500 mt-1">{selectedSeats.length} 个座位</div>
            </div>
          </div>

          <div className="flex space-x-4">
            <button
              type="button"
              onClick={() => router.back()}
              className="flex-1 bg-gray-200 text-gray-800 py-3 rounded-lg font-semibold hover:bg-gray-300 transition"
            >
              返回
            </button>
            <button
              type="button"
              onClick={() => void handleBooking()}
              disabled={selectedSeats.length === 0 || processing}
              className="flex-1 bg-red-600 text-white py-3 rounded-lg font-semibold hover:bg-red-700 transition disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              {processing ? '处理中...' : '确认购票'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function BookingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center min-h-screen">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
        </div>
      }
    >
      <BookingContent />
    </Suspense>
  );
}
