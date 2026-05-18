'use client';

/* eslint-disable @next/next/no-img-element */

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Screening, Movie, Order, Cinema } from '@/types';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Noto_Sans_SC, Noto_Serif_SC } from 'next/font/google';
import FileUpload from '@/components/FileUpload';
import { ImageUploadUtils } from '@/lib/uploadUtils';
import EditScreeningForm from '@/components/EditScreeningForm';

type ScreeningWithRelations = Screening & {
  movie?: Movie;
  endTime?: Date | string;
};

type OrderWithRelations = Order & {
  user?: {
    id?: string;
    username?: string;
  };
};

const notoSans = Noto_Sans_SC({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
});

const notoSerif = Noto_Serif_SC({
  subsets: ['latin'],
  weight: ['500', '700'],
});

const CINEMA_PAGE_SIZE_OPTIONS = [6, 10, 20, 50];
type CinemaListKey = 'screenings' | 'movies' | 'orders';

const initialCinemaListPages: Record<CinemaListKey, number> = {
  screenings: 1,
  movies: 1,
  orders: 1,
};

const initialCinemaListPageSizes: Record<CinemaListKey, number> = {
  screenings: 10,
  movies: 6,
  orders: 10,
};

type PaginationControlsProps = {
  total: number;
  page: number;
  pageSize: number;
  itemName: string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

function PaginationControls({
  total,
  page,
  pageSize,
  itemName,
  onPageChange,
  onPageSizeChange,
}: PaginationControlsProps) {
  if (total === 0) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(total, safePage * pageSize);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 bg-white/90 px-4 py-3 text-sm text-slate-700 md:flex-row md:items-center md:justify-between">
      <div>
        显示 {startItem}-{endItem}，共 {total} {itemName}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <span>每页</span>
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="rounded-xl border border-slate-300/90 bg-white/95 px-3 py-1.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
          >
            {CINEMA_PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="rounded-md border border-slate-300 bg-white/90 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          上一页
        </button>
        <span className="min-w-16 text-center">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className="rounded-md border border-slate-300 bg-white/90 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          下一页
        </button>
      </div>
    </div>
  );
}

export default function CinemaDashboard() {
  const [activeTab, setActiveTab] = useState('verification');
  const [cinema, setCinema] = useState<Cinema | null>(null);
  const [screenings, setScreenings] = useState<ScreeningWithRelations[]>([]);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [orders, setOrders] = useState<OrderWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddScreening, setShowAddScreening] = useState(false);
  const [editingScreening, setEditingScreening] = useState<string | null>(null);
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null);
  const [screeningSearchTerm, setScreeningSearchTerm] = useState('');
  const [screeningStatusFilter, setScreeningStatusFilter] = useState<'' | Screening['status']>('');
  const [movieSearchTerm, setMovieSearchTerm] = useState('');
  const [listPages, setListPages] =
    useState<Record<CinemaListKey, number>>(initialCinemaListPages);
  const [listPageSizes, setListPageSizes] =
    useState<Record<CinemaListKey, number>>(initialCinemaListPageSizes);
  const { user } = useAuth();
  const router = useRouter();

  const setListPage = (key: CinemaListKey, page: number) => {
    setListPages((prev) => ({ ...prev, [key]: Math.max(1, page) }));
  };

  const setListPageSize = (key: CinemaListKey, pageSize: number) => {
    setListPageSizes((prev) => ({ ...prev, [key]: pageSize }));
    setListPages((prev) => ({ ...prev, [key]: 1 }));
  };

  const getPaginatedItems = <T,>(items: T[], key: CinemaListKey): T[] => {
    const pageSize = listPageSizes[key];
    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const page = Math.min(Math.max(listPages[key], 1), totalPages);
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  };

  const scrollToElement = (elementId: string, delay = 100) => {
    window.setTimeout(() => {
      document.getElementById(elementId)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, delay);
  };

  const [verificationData, setVerificationData] = useState({
    realName: '',
    idCardNumber: '',
    phoneNumber: '',
  });

  const [uploadedUrls, setUploadedUrls] = useState({
    idCardFrontUrl: '',
    idCardBackUrl: '',
    businessLicenseUrl: '',
  });

  const handleIdCardFrontUpload = (fileUrl: string) => {
    setUploadedUrls(prev => ({ ...prev, idCardFrontUrl: fileUrl }));
  };

  const handleIdCardBackUpload = (fileUrl: string) => {
    setUploadedUrls(prev => ({ ...prev, idCardBackUrl: fileUrl }));
  };

  const handleBusinessLicenseUpload = (fileUrl: string) => {
    setUploadedUrls(prev => ({ ...prev, businessLicenseUrl: fileUrl }));
  };

  const fetchVerificationData = useCallback(async () => {
    if (!user?.id) return;

    try {
      const response = await fetch('/api/cinema/verification');
      if (!response.ok) return;

      const data = (await response.json()) as { cinema?: Cinema };
      if (!data.cinema) return;

      setCinema(data.cinema);
      setVerificationData({
        realName: data.cinema.verificationData?.realName || '',
        idCardNumber: data.cinema.verificationData?.idCardNumber || '',
        phoneNumber: data.cinema.verificationData?.phoneNumber || '',
      });
      setUploadedUrls({
        idCardFrontUrl: data.cinema.verificationData?.idCardFrontUrl || '',
        idCardBackUrl: data.cinema.verificationData?.idCardBackUrl || '',
        businessLicenseUrl: data.cinema.verificationData?.businessLicenseUrl || '',
      });
    } catch (error) {
      console.error('获取影院认证信息失败:', error);
    }
  }, [user?.id]);

  const fetchData = useCallback(async () => {
    if (!user?.id) return;

    setLoading(true);
    try {
      const cinemaResponse = await fetch('/api/cinema/verification');
      let currentCinema: Cinema | null = null;

      if (cinemaResponse.ok) {
        const cinemaData = (await cinemaResponse.json()) as { cinema?: Cinema };
        if (cinemaData.cinema) {
          currentCinema = cinemaData.cinema;
          setCinema(currentCinema);
        }
      }

      const moviesRes = await fetch('/api/movies');
      if (moviesRes.ok) {
        const moviesData: unknown = await moviesRes.json();
        setMovies(Array.isArray(moviesData) ? (moviesData as Movie[]) : []);
      } else {
        setMovies([]);
      }

      if (!currentCinema) {
        setScreenings([]);
        setOrders([]);
        return;
      }

      const screeningsRes = await fetch(`/api/screenings?cinemaId=${currentCinema.id}`);
      if (screeningsRes.ok) {
        const screeningsData: unknown = await screeningsRes.json();
        setScreenings(
          Array.isArray(screeningsData) ? (screeningsData as ScreeningWithRelations[]) : []
        );
      } else {
        setScreenings([]);
      }

      const ordersRes = await fetch('/api/orders');
      if (ordersRes.ok) {
        const ordersData: unknown = await ordersRes.json();
        setOrders(Array.isArray(ordersData) ? (ordersData as OrderWithRelations[]) : []);
      } else {
        setOrders([]);
      }
    } catch (error) {
      console.error('获取影院数据失败:', error);
      setScreenings([]);
      setMovies([]);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    if (user.role !== 'cinema') {
      router.push('/');
      return;
    }

    void fetchVerificationData();
    void fetchData();
  }, [user, router, fetchVerificationData, fetchData]);

  const handleVerificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!cinema) {
      const missingFiles = !uploadedUrls.idCardFrontUrl || !uploadedUrls.idCardBackUrl || !uploadedUrls.businessLicenseUrl;
      if (missingFiles) {
        alert('首次认证必须上传全部证件。');
        return;
      }
    }

    try {
      const response = await fetch('/api/cinema/verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          realName: verificationData.realName,
          idCardNumber: verificationData.idCardNumber,
          phoneNumber: verificationData.phoneNumber,
          idCardFrontUrl: uploadedUrls.idCardFrontUrl,
          idCardBackUrl: uploadedUrls.idCardBackUrl,
          businessLicenseUrl: uploadedUrls.businessLicenseUrl,
        }),
      });

      const data = (await response.json()) as {
        message?: string;
        error?: string;
        cinema?: Cinema;
      };

      if (response.ok) {
        alert(data.message || '提交成功');
        if (data.cinema) {
          setCinema(data.cinema);
          setUploadedUrls({
            idCardFrontUrl: data.cinema.verificationData?.idCardFrontUrl || '',
            idCardBackUrl: data.cinema.verificationData?.idCardBackUrl || '',
            businessLicenseUrl: data.cinema.verificationData?.businessLicenseUrl || '',
          });
        }
      } else {
        alert(data.error || '提交失败');
      }
    } catch (error) {
      console.error('提交认证失败:', error);
      alert('提交失败');
    }
  };

  const handleAddScreening = async (screeningData: Omit<Screening, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      const response = await fetch('/api/screenings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(screeningData),
      });

      if (!response.ok) {
        alert('新增场次失败');
        return;
      }

      await fetchData();
      setShowAddScreening(false);
      setSelectedMovieId(null);
      alert('新增场次成功');
    } catch (error) {
      console.error('新增场次失败:', error);
      alert('新增场次失败');
    }
  };

  const handleEditScreening = async (id: string, updateData: Partial<Screening>) => {
    try {
      const response = await fetch('/api/screenings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id, ...updateData }),
      });

      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        alert(`修改场次失败: ${data.error || '未知错误'}`);
        return;
      }

      await fetchData();
      setEditingScreening(null);
      alert('修改场次成功');
    } catch (error) {
      console.error('修改场次失败:', error);
      alert('修改场次失败');
    }
  };

  const handleCancelScreening = async (id: string) => {
    const screening = screenings.find(item => item.id === id);
    const movie = movies.find(item => item.id === screening?.movieId);

    const message = `确定要取消场次“${movie?.title || '未知电影'}”吗？\n放映时间：${
      screening ? new Date(screening.startTime).toLocaleString('zh-CN') : '未知时间'
    }\n\n取消后系统会自动退款并发送通知。`;

    if (!confirm(message)) {
      return;
    }

    try {
      const response = await fetch(`/api/screenings/${id}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reason: '影院取消场次' }),
      });

      const data = (await response.json()) as {
        error?: string;
        cancelledOrders?: number;
        refundedAmount?: number;
      };

      if (!response.ok) {
        alert(`取消场次失败: ${data.error || '未知错误'}`);
        return;
      }

      alert(`场次已取消，已通知 ${data.cancelledOrders ?? 0} 位用户，退款总额 ¥${data.refundedAmount ?? 0}`);
      await fetchData();
    } catch (error) {
      console.error('取消场次失败:', error);
      alert('取消场次失败');
    }
  };

  const handleManualConsume = async (orderId: string) => {
    try {
      const response = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: 'ticket_collected' }),
      });

      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        alert(`手动核销失败: ${data.error || '未知错误'}`);
        return;
      }

      alert('手动核销成功');
      setOrders(prev => prev.map(order =>
        order.id === orderId
          ? { ...order, status: 'ticket_collected', updatedAt: new Date() }
          : order
      ));
    } catch (error) {
      console.error('手动核销请求失败:', error);
      alert('手动核销请求失败，请检查网络连接');
    }
  };

  const handleAddScreeningForMovie = (movieId: string) => {
    setSelectedMovieId(movieId);
    setShowAddScreening(true);
    setEditingScreening(null);
    setActiveTab('screenings');
    scrollToElement('screening-add-form');
  };

  const handleCancelAddScreening = () => {
    setShowAddScreening(false);
    setSelectedMovieId(null);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'approved':
        return 'bg-green-100 text-green-800';
      case 'rejected':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending':
        return '待审核';
      case 'approved':
        return '已通过';
      case 'rejected':
        return '已拒绝';
      default:
        return '未知';
    }
  };

  const canManage = cinema?.verificationStatus === 'approved';
  const getMovieForScreening = (screening: ScreeningWithRelations) =>
    screening.movie || movies.find(item => item.id === screening.movieId);

  const filteredScreenings = screenings.filter((screening) => {
    const movie = getMovieForScreening(screening);
    const keyword = screeningSearchTerm.trim().toLowerCase();
    const statusMatched = !screeningStatusFilter || screening.status === screeningStatusFilter;

    if (!statusMatched) {
      return false;
    }

    if (!keyword) {
      return true;
    }

    return [
      movie?.title || '',
      `${screening.screenNumber}号厅`,
      new Date(screening.startTime).toLocaleString('zh-CN'),
      screening.status === 'scheduled' ? '已安排' : '已取消',
    ]
      .join(' ')
      .toLowerCase()
      .includes(keyword);
  });

  const filteredMovies = movies.filter(movie =>
    movie.title.toLowerCase().includes(movieSearchTerm.trim().toLowerCase())
  );

  const paginatedScreenings = getPaginatedItems(filteredScreenings, 'screenings');
  const paginatedMovies = getPaginatedItems(filteredMovies, 'movies');
  const paginatedOrders = getPaginatedItems(orders, 'orders');

  if (loading) {
    return (
      <div
        className={`${notoSans.className} flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[linear-gradient(130deg,var(--scene-bg-a),var(--scene-bg-b))]`}
      >
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />
      </div>
    );
  }

  return (
    <div
      className={`${notoSans.className} relative isolate min-h-[calc(100vh-4rem)] overflow-hidden bg-[linear-gradient(130deg,var(--scene-bg-a),var(--scene-bg-b))]`}
    >
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-orange-300/20 blur-3xl animate-drift-slower" />
      <div className="pointer-events-none absolute right-0 top-8 h-80 w-80 rounded-full bg-cyan-300/18 blur-3xl animate-drift-slow" />
      <div className="pointer-events-none absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-amber-200/24 blur-3xl animate-drift-slower" />

      <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <section className="mb-6 rounded-[30px] border border-white/70 bg-white/85 p-6 shadow-[0_30px_90px_-45px_rgba(15,23,42,0.45)] backdrop-blur-xl animate-rise-in sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--scene-muted)]">
            CINEMA CONSOLE
          </p>
          <h1 className={`${notoSerif.className} mt-2 text-4xl text-[var(--scene-ink)]`}>影院管理后台</h1>
          <p className="mt-2 text-sm text-[var(--scene-muted)]">
            管理认证、场次、订单与影院信息，保持面向用户展示内容实时更新。
          </p>
        </section>

        <div className="mb-8 rounded-2xl border border-white/70 bg-white/85 px-4 py-3 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl animate-rise-in-delay">
          <nav className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab('verification')}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              activeTab === 'verification'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-[0_12px_24px_-16px_rgba(234,88,12,0.9)]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            影院认证
          </button>
          <button
            onClick={() => setActiveTab('screenings')}
            disabled={!canManage}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              activeTab === 'screenings'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-[0_12px_24px_-16px_rgba(234,88,12,0.9)]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            } disabled:opacity-50`}
          >
            场次管理
          </button>
          <button
            onClick={() => setActiveTab('movies')}
            disabled={!canManage}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              activeTab === 'movies'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-[0_12px_24px_-16px_rgba(234,88,12,0.9)]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            } disabled:opacity-50`}
          >
            影片管理
          </button>
          <button
            onClick={() => setActiveTab('info')}
            disabled={!canManage}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              activeTab === 'info'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-[0_12px_24px_-16px_rgba(234,88,12,0.9)]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            } disabled:opacity-50`}
          >
            基本信息
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            disabled={!canManage}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              activeTab === 'orders'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-[0_12px_24px_-16px_rgba(234,88,12,0.9)]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            } disabled:opacity-50`}
          >
            订单管理
          </button>
        </nav>
      </div>

      {activeTab === 'verification' && (
        <div className="space-y-6">
          {cinema && (
            <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-slate-500">影院名称</div>
                  <div className="text-lg font-medium text-slate-900">{cinema.name}</div>
                </div>
                <span className={`px-3 py-1 text-xs font-semibold rounded-full ${getStatusBadge(cinema.verificationStatus)}`}>
                  {getStatusText(cinema.verificationStatus)}
                </span>
              </div>
              {cinema.verificationStatus === 'rejected' && cinema.verificationData?.rejectionReason && (
                <p className="text-sm text-red-600 mt-3">拒绝原因：{cinema.verificationData.rejectionReason}</p>
              )}
            </div>
          )}

          <form
            onSubmit={handleVerificationSubmit}
            className="rounded-2xl border border-white/70 bg-white/85 p-6 space-y-6 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-900">真实姓名</label>
                <input
                  type="text"
                  value={verificationData.realName}
                  onChange={(e) => setVerificationData(prev => ({ ...prev, realName: e.target.value }))}
                  required
                  className="mt-1 w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-200"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-900">身份证号码</label>
                <input
                  type="text"
                  value={verificationData.idCardNumber}
                  onChange={(e) => setVerificationData(prev => ({ ...prev, idCardNumber: e.target.value }))}
                  required
                  className="mt-1 w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-200"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-900">联系电话</label>
                <input
                  type="text"
                  value={verificationData.phoneNumber}
                  onChange={(e) => setVerificationData(prev => ({ ...prev, phoneNumber: e.target.value }))}
                  required
                  className="mt-1 w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 mb-2">身份证正面</p>
                <FileUpload
                  type="idCardFront"
                  currentFile={uploadedUrls.idCardFrontUrl}
                  entityId={`cinema-${user?.id || 'unknown'}-id-front`}
                  onUpload={handleIdCardFrontUpload}
                  showText={false}
                >
                  <span className="inline-flex px-3 py-2 bg-orange-50 text-orange-700 rounded-md text-sm">上传正面</span>
                </FileUpload>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900 mb-2">身份证反面</p>
                <FileUpload
                  type="idCardBack"
                  currentFile={uploadedUrls.idCardBackUrl}
                  entityId={`cinema-${user?.id || 'unknown'}-id-back`}
                  onUpload={handleIdCardBackUpload}
                  showText={false}
                >
                  <span className="inline-flex px-3 py-2 bg-orange-50 text-orange-700 rounded-md text-sm">上传反面</span>
                </FileUpload>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900 mb-2">营业执照</p>
                <FileUpload
                  type="businessLicense"
                  currentFile={uploadedUrls.businessLicenseUrl}
                  entityId={`cinema-${user?.id || 'unknown'}-license`}
                  onUpload={handleBusinessLicenseUpload}
                  showText={false}
                >
                  <span className="inline-flex px-3 py-2 bg-orange-50 text-orange-700 rounded-md text-sm">上传执照</span>
                </FileUpload>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-6 py-2 rounded-md bg-gradient-to-r from-orange-500 to-amber-500 text-white transition hover:from-orange-600 hover:to-amber-600"
              >
                {cinema ? '更新认证信息' : '提交认证'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'screenings' && canManage && cinema && (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>场次管理</h2>
            <button
              onClick={() => {
                setSelectedMovieId(null);
                setEditingScreening(null);
                setShowAddScreening(true);
                scrollToElement('screening-add-form');
              }}
              className="px-4 py-2 rounded-md bg-gradient-to-r from-orange-500 to-amber-500 text-white transition hover:from-orange-600 hover:to-amber-600"
            >
              新增场次
            </button>
          </div>

          <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
              <input
                type="text"
                placeholder="搜索电影名称、影厅或放映时间"
                value={screeningSearchTerm}
                onChange={(event) => {
                  setScreeningSearchTerm(event.target.value);
                  setListPage('screenings', 1);
                }}
                className="rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-500 focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
              />
              <select
                value={screeningStatusFilter}
                onChange={(event) => {
                  setScreeningStatusFilter(event.target.value as '' | Screening['status']);
                  setListPage('screenings', 1);
                }}
                className="rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
              >
                <option value="">全部状态</option>
                <option value="scheduled">已安排</option>
                <option value="cancelled">已取消</option>
              </select>
            </div>
          </div>

          {showAddScreening && (
            <div id="screening-add-form" className="scroll-mt-24 rounded-2xl border border-white/70 bg-white/85 p-6 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
              <AddScreeningForm
                key={selectedMovieId ?? 'new-screening'}
                movies={movies}
                cinemaId={cinema.id}
                cinema={cinema}
                selectedMovieId={selectedMovieId}
                onSubmit={handleAddScreening}
                onCancel={handleCancelAddScreening}
              />
            </div>
          )}

          {editingScreening && (
            <div id="screening-edit-form" className="scroll-mt-24 rounded-2xl border border-white/70 bg-white/85 p-6 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
              {(() => {
                const screening = screenings.find(item => item.id === editingScreening);
                const movie = movies.find(item => item.id === screening?.movieId) || null;
                if (!screening) return null;
                return (
                  <EditScreeningForm
                    screening={screening}
                    movie={movie}
                    onSubmit={handleEditScreening}
                    onCancel={() => setEditingScreening(null)}
                  />
                );
              })()}
            </div>
          )}

          <div className="rounded-2xl border border-white/70 bg-white/85 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">电影</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">影厅</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">开始时间</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">票价</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">座位</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {paginatedScreenings.map((screening) => {
                  const movie = getMovieForScreening(screening);
                  return (
                    <tr key={screening.id}>
                      <td className="px-4 py-3 text-sm text-gray-900">{movie?.title || '未知电影'}</td>
                      <td className="px-4 py-3 text-sm text-gray-500">{screening.screenNumber}号厅</td>
                      <td className="px-4 py-3 text-sm text-gray-500">
                        {new Date(screening.startTime).toLocaleString('zh-CN')}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-500">¥{screening.price}</td>
                      <td className="px-4 py-3 text-sm text-gray-500">
                        {screening.availableSeats}/{screening.totalSeats}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-500">
                        {screening.status === 'scheduled' ? '已安排' : '已取消'}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {screening.status !== 'cancelled' && (
                          <div className="flex gap-3">
                            <button
                              onClick={() => {
                                setShowAddScreening(false);
                                setSelectedMovieId(null);
                                setEditingScreening(screening.id);
                                scrollToElement('screening-edit-form');
                              }}
                              className="text-orange-700 hover:text-orange-800"
                            >
                              编辑
                            </button>
                            <button onClick={() => handleCancelScreening(screening.id)} className="text-rose-600 hover:text-rose-700">
                              取消
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredScreenings.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-gray-500">暂无匹配场次</div>
            )}
            <PaginationControls
              total={filteredScreenings.length}
              page={listPages.screenings}
              pageSize={listPageSizes.screenings}
              itemName="个场次"
              onPageChange={(page) => setListPage('screenings', page)}
              onPageSizeChange={(pageSize) => setListPageSize('screenings', pageSize)}
            />
          </div>
        </div>
      )}

      {activeTab === 'movies' && canManage && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>影片列表</h2>
            <input
              type="text"
              placeholder="搜索电影名称"
              value={movieSearchTerm}
              onChange={(e) => {
                setMovieSearchTerm(e.target.value);
                setListPage('movies', 1);
              }}
              className="w-64 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-200"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedMovies.map(movie => (
              <div key={movie.id} className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
                <div className="text-lg font-medium text-slate-900">{movie.title}</div>
                <div className="mt-1 text-sm text-slate-500">评分：{movie.rating}</div>
                <div className="text-sm text-slate-500">时长：{movie.duration} 分钟</div>
                <button
                  onClick={() => handleAddScreeningForMovie(movie.id)}
                  className="mt-3 rounded-md bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-2 text-sm text-white transition hover:from-orange-600 hover:to-amber-600"
                >
                  为该电影新增场次
                </button>
              </div>
            ))}
          </div>
          {filteredMovies.length === 0 && (
            <div className="rounded-2xl border border-white/70 bg-white/85 px-4 py-8 text-center text-sm text-slate-500 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
              暂无匹配影片
            </div>
          )}
          {filteredMovies.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
              <PaginationControls
                total={filteredMovies.length}
                page={listPages.movies}
                pageSize={listPageSizes.movies}
                itemName="部影片"
                onPageChange={(page) => setListPage('movies', page)}
                onPageSizeChange={(pageSize) => setListPageSize('movies', pageSize)}
              />
            </div>
          )}
        </div>
      )}

      {activeTab === 'info' && canManage && cinema && (
        <CinemaInfoManagement cinema={cinema} onUpdateCinema={setCinema} />
      )}

      {activeTab === 'orders' && canManage && cinema && (
        <div className="rounded-2xl border border-white/70 bg-white/85 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">订单号</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">用户</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">场次</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">座位</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">总价</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">创建时间</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginatedOrders.map(order => {
                const screening = screenings.find(item => item.id === order.screeningId);
                const movie = screening?.movie || movies.find(item => item.id === screening?.movieId);

                const statusText = order.status === 'paid'
                  ? '已付款'
                  : order.status === 'ticket_collected'
                  ? '已取票'
                  : order.status === 'cancelled'
                  ? '已取消'
                  : order.status === 'refunded'
                  ? '已退款'
                  : order.status === 'completed'
                  ? '已完成'
                  : '其他';

                return (
                  <tr key={order.id}>
                    <td className="px-4 py-3 text-sm text-gray-900">{order.id}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {order.userId ? (
                        <Link
                          href={`/users/${order.userId}`}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {order.user?.username || order.userId}
                        </Link>
                      ) : (
                        order.user?.username || '未知用户'
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {movie?.title || '未知电影'} - {screening?.screenNumber || '-'}号厅
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {order.seats.map(seat => `${seat.row}排${seat.number}座`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">¥{order.totalPrice}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">{statusText}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">{new Date(order.createdAt).toLocaleString('zh-CN')}</td>
                    <td className="px-4 py-3 text-sm">
                      {order.status === 'paid' && (
                        <button onClick={() => handleManualConsume(order.id)} className="text-green-600 hover:text-green-800">
                          手动核销
                        </button>
                      )}
                      {order.status === 'ticket_collected' && (
                        <span className="text-green-700">已核销</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {orders.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-gray-500">暂无订单数据</div>
          )}
          <PaginationControls
            total={orders.length}
            page={listPages.orders}
            pageSize={listPageSizes.orders}
            itemName="个订单"
            onPageChange={(page) => setListPage('orders', page)}
            onPageSizeChange={(pageSize) => setListPageSize('orders', pageSize)}
          />
        </div>
      )}

      {!canManage && ['screenings', 'movies', 'orders', 'info'].includes(activeTab) && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <p className="text-sm text-amber-700">请先完成影院认证并通过审核后，再使用管理功能。</p>
        </div>
      )}
      </div>
    </div>
  );
}
function AddScreeningForm({ 
  movies, 
  cinemaId,
  cinema,
  selectedMovieId,
  onSubmit, 
  onCancel 
}: { 
  movies: Movie[];
  cinemaId: string;
  cinema: Cinema;
  selectedMovieId: string | null;
  onSubmit: (data: Omit<Screening, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onCancel: () => void;
}) {
  const [formData, setFormData] = useState({
    movieId: selectedMovieId || '',
    cinemaId: cinemaId,
    screenNumber: 1,
    startTime: '',
    price: 50,
    availableSeats: 80,
    totalSeats: 80,
    status: 'scheduled' as 'scheduled' | 'cancelled',
  });

  // 当 selectedMovieId 变化时，同步更新 formData.movieId

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const newValue = type === 'number' ? Number(value) : value;
    
    setFormData(prev => {
      // 总座位数变化时，同步更新可用座位数
      if (name === 'totalSeats') {
        return {
          ...prev,
          [name]: newValue as number,
          availableSeats: newValue as number, // 初始可用座位数等于总座位数
        };
      }
      
      return {
        ...prev,
        [name]: newValue,
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...formData,
      startTime: new Date(formData.startTime),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <label className="text-sm font-medium text-slate-900">选择电影</label>
          {selectedMovieId ? (
            <div className="mt-2 block w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-sm text-slate-900">
              {movies.find(m => m.id === selectedMovieId)?.title || '未知电影'}
            </div>
          ) : (
            <select
              name="movieId"
              value={formData.movieId}
              onChange={handleChange}
              required
              className="mt-2 block w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
            >
              <option value="">请选择电影</option>
              {movies.map((movie) => (
                <option key={movie.id} value={movie.id}>
                  {movie.title}
                </option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label className="text-sm font-medium text-slate-900">影厅</label>
          <select
            name="screenNumber"
            value={formData.screenNumber}
            onChange={handleChange}
            required
            className="mt-2 block w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
          >
            {Array.from({ length: cinema.totalScreens }, (_, i) => i + 1).map(num => (
              <option key={num} value={num}>{num}号厅</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-slate-900">放映时间</label>
          <input
            type="datetime-local"
            name="startTime"
            value={formData.startTime}
            onChange={handleChange}
            required
            min={new Date().toISOString().slice(0, 16)} // 最小值为当前时间
            className="mt-2 block w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
          />
          <p className="mt-2 text-xs text-slate-500">结束时间会根据电影时长自动计算</p>
        </div>
        <div>
          <label className="text-sm font-medium text-slate-900">价格</label>
          <input
            type="number"
            name="price"
            value={formData.price}
            onChange={handleChange}
            required
            className="mt-2 block w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-slate-900">座位布局</label>
          <select
            name="totalSeats"
            value={formData.totalSeats}
            onChange={handleChange}
            required
            className="mt-2 block w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
          >
            <option value="40">小型影厅 - 5行8列（40座）</option>
            <option value="48">小型影厅 - 6行8列（48座）</option>
            <option value="54">中型影厅 - 6行9列（54座）</option>
            <option value="60">中型影厅 - 6行10列（60座）</option>
            <option value="70">大型影厅 - 7行10列（70座）</option>
            <option value="80">大型影厅 - 8行10列（80座）</option>
            <option value="90">超大影厅 - 9行10列（90座）</option>
            <option value="100">超大影厅 - 10行10列（100座）</option>
            <option value="144">巨幕影厅 - 12行12列（144座）</option>
          </select>
          <p className="mt-2 text-xs text-slate-500">前 2 排默认 VIP 座位</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 pt-1">
        <button
          type="submit"
          className="rounded-md bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2 text-sm font-medium text-white transition hover:from-orange-600 hover:to-amber-600"
        >
          保存
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-slate-300 bg-white/90 px-5 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
        >
          取消
        </button>
      </div>
    </form>
  );
}

function CinemaInfoManagement({ 
  cinema, 
  onUpdateCinema 
}: { 
  cinema: Cinema;
  onUpdateCinema: (cinema: Cinema) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: cinema.name || '',
    address: cinema.address || '',
    description: cinema.description || '',
    totalScreens: cinema.totalScreens || 1,
    poster: null as File | null,
  });
  const [loading, setLoading] = useState(false);

  const handleEdit = () => {
    setFormData({
      name: cinema.name || '',
      address: cinema.address || '',
      description: cinema.description || '',
      totalScreens: cinema.totalScreens || 1,
      poster: null,
    });
    setEditing(true);
  };

  const handleCancel = () => {
    setEditing(false);
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append('cinemaId', cinema.id);
      formDataToSend.append('name', formData.name);
      formDataToSend.append('address', formData.address);
      formDataToSend.append('description', formData.description);
      formDataToSend.append('totalScreens', formData.totalScreens.toString());
      
      if (formData.poster) {
        formDataToSend.append('poster', formData.poster);
      }

      const response = await fetch('/api/cinema/info', {
        method: 'PUT',
        body: formDataToSend,
      });

      if (response.ok) {
        const data = await response.json();
        onUpdateCinema(data.cinema);
        setEditing(false);
        alert('影院基本信息更新成功');
      } else {
        const error = await response.json();
        alert(`更新失败：${error.error || '未知错误'}`);
      }
    } catch (error) {
      console.error('更新影院信息失败:', error);
      alert('更新失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  if (editing) {
    return (
      <div className="rounded-2xl border border-white/70 bg-white/85 p-6 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
        <h2 className={`${notoSerif.className} mb-6 text-2xl text-slate-900`}>编辑影院基本信息</h2>
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-slate-900">影院名称</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({...formData, name: e.target.value})}
                required
                className="mt-2 block w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-900">影厅数量</label>
              <select
                value={formData.totalScreens}
                onChange={(e) => setFormData({...formData, totalScreens: parseInt(e.target.value)})}
                required
                className="mt-2 block w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
              >
                <option value={1}>1个影厅</option>
                <option value={2}>2个影厅</option>
                <option value={3}>3个影厅</option>
                <option value={4}>4个影厅</option>
                <option value={5}>5个影厅</option>
                <option value={6}>6个影厅</option>
                <option value={8}>8个影厅</option>
                <option value={10}>10个影厅</option>
                <option value={12}>12个影厅</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-900">影院地址</label>
            <textarea
              value={formData.address}
              onChange={(e) => setFormData({...formData, address: e.target.value})}
              required
              rows={3}
              className="mt-2 block w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-900">影院描述</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({...formData, description: e.target.value})}
              rows={4}
              className="mt-2 block w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200"
              placeholder="请描述影院特色、设施、交通等信息..."
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-900">影院海报</label>
            <div className="mt-2">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setFormData({...formData, poster: e.target.files?.[0] || null})}
                className="block w-full text-sm text-slate-500 file:mr-4 file:rounded-md file:border-0 file:bg-orange-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-orange-700 hover:file:bg-orange-100"
              />
              {cinema.avatarUrl && (
                <div className="mt-4">
                  <p className="mb-2 text-sm text-slate-600">当前海报：</p>
                  <img
                    src={ImageUploadUtils.getImageUrlWithTimestamp(cinema.avatarUrl)}
                    alt="影院海报"
                    className="h-32 w-auto rounded-xl border border-white/70 object-cover shadow-md"
                    onError={(e) => {
                      console.error('当前海报加载失败:', cinema.avatarUrl);
                      const target = e.currentTarget;
                      target.style.display = 'none';
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleSave}
              disabled={loading}
              className="rounded-md bg-gradient-to-r from-orange-500 to-amber-500 px-6 py-2 text-sm font-medium text-white transition hover:from-orange-600 hover:to-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? '保存中...' : '保存'}
            </button>
            <button
              onClick={handleCancel}
              disabled={loading}
              className="rounded-md border border-slate-300 bg-white/90 px-6 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              取消
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/70 bg-white/85 p-6 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl">
      <div className="mb-6 flex items-center justify-between">
        <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>影院基本信息</h2>
        <button
          onClick={handleEdit}
          className="rounded-md bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-sm font-medium text-white transition hover:from-orange-600 hover:to-amber-600"
        >
          编辑信息
        </button>
      </div>

      <div className="space-y-6">
        {/* 影院海报 */}
        <div className="flex justify-center">
          <div className="relative">
            {cinema.avatarUrl ? (
              <img
                src={ImageUploadUtils.getImageUrlWithTimestamp(cinema.avatarUrl)}
                alt="影院海报"
                className="h-64 w-64 rounded-2xl border border-white/70 object-cover shadow-lg"
                onError={(e) => {
                  console.error('影院海报加载失败:', cinema.avatarUrl);
                  const target = e.currentTarget;
                  target.style.display = 'none';
                  const placeholder = target.nextElementSibling as HTMLElement;
                  if (placeholder && placeholder.classList.contains('poster-placeholder')) {
                    placeholder.style.display = 'flex';
                  }
                }}
              />
            ) : (
              <div className="flex h-64 w-64 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100">
                <div className="text-center">
                  <div className="mb-2 text-6xl text-slate-500">影</div>
                  <div className="text-sm text-slate-500">暂无海报</div>
                </div>
              </div>
            )}
            <div 
              className="poster-placeholder absolute inset-0 flex h-64 w-64 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-sm text-slate-500"
              style={{ display: 'none' }}
            >
              <div className="text-center">海报加载失败</div>
            </div>
          </div>
        </div>

        {/* 基本信息 */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4">
            <h3 className="text-sm font-medium text-slate-500">影院名称</h3>
            <p className="mt-1 text-lg text-slate-900">{cinema.name || '未设置'}</p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4">
            <h3 className="text-sm font-medium text-slate-500">影厅数量</h3>
            <p className="mt-1 text-lg text-slate-900">{cinema.totalScreens || 1}个影厅</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4">
          <h3 className="text-sm font-medium text-slate-500">影院地址</h3>
          <p className="mt-1 text-base text-slate-900">{cinema.address || '未设置'}</p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white/85 p-4">
          <h3 className="text-sm font-medium text-slate-500">影院描述</h3>
          <p className="mt-1 whitespace-pre-wrap text-base text-slate-900">{cinema.description || '未设置'}</p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-800">
            <strong>提示：</strong>影院的基本信息会展示给用户，请保持名称、地址和描述实时准确。
          </p>
        </div>
      </div>
    </div>
  );
}






