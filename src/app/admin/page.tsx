'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Actor, Movie, Cinema, User, Order, Screening } from '@/types';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Noto_Sans_SC, Noto_Serif_SC } from 'next/font/google';
import FileUpload from '@/components/FileUpload';
import { ImageUploadUtils } from '@/lib/uploadUtils';
import SmartImage from '@/components/SmartImage';
import { formatBoxOffice, normalizeBoxOffice } from '@/lib/boxOffice';

const notoSans = Noto_Sans_SC({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
});

const notoSerif = Noto_Serif_SC({
  subsets: ['latin'],
  weight: ['500', '700'],
});

const panelClass =
  'rounded-2xl border border-white/70 bg-white/85 p-6 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl';
const panelCompactClass =
  'rounded-2xl border border-white/70 bg-white/85 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl';
const tableWrapClass =
  'rounded-2xl border border-white/70 bg-white/90 shadow-[0_22px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-xl overflow-hidden';
const inputClass =
  'w-full rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200';
const selectClass =
  'rounded-xl border border-slate-300/90 bg-white/95 px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-2 focus:ring-orange-200';
const primaryButtonClass =
  'rounded-md bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-sm font-medium text-white transition hover:from-orange-600 hover:to-amber-600';
const secondaryButtonClass =
  'rounded-md border border-slate-300 bg-white/90 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50';
const modalOverlayClass =
  'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm';
const modalCardClass =
  'w-full rounded-2xl border border-white/70 bg-white/95 p-6 shadow-[0_30px_70px_-35px_rgba(15,23,42,0.55)]';

const ADMIN_PAGE_SIZE_OPTIONS = [10, 20, 50];
type AdminListKey = 'movies' | 'actors' | 'cinemas' | 'cinemaInfo' | 'orders' | 'users';

const initialAdminListPages: Record<AdminListKey, number> = {
  movies: 1,
  actors: 1,
  cinemas: 1,
  cinemaInfo: 1,
  orders: 1,
  users: 1,
};

const initialAdminListPageSizes: Record<AdminListKey, number> = {
  movies: 10,
  actors: 10,
  cinemas: 10,
  cinemaInfo: 10,
  orders: 10,
  users: 10,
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
    <div className="flex flex-col gap-3 border-t border-slate-100 bg-white px-4 py-3 text-sm text-slate-700 md:flex-row md:items-center md:justify-between">
      <div>
        显示 {startItem}-{endItem}，共 {total} {itemName}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <span>每页</span>
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className={selectClass}
          >
            {ADMIN_PAGE_SIZE_OPTIONS.map((option) => (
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
          className={`${secondaryButtonClass} px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50`}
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
          className={`${secondaryButtonClass} px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50`}
        >
          下一页
        </button>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  type AdminOrder = Order & {
    screening?: Partial<Screening> | null;
    movie?: Partial<Movie> | null;
    cinema?: Partial<Cinema> | null;
    user?: User | null;
  };

  const [activeTab, setActiveTab] = useState('overview');
  const [movies, setMovies] = useState<Movie[]>([]);
  const [actors, setActors] = useState<Actor[]>([]);
  const [cinemas, setCinemas] = useState<(Cinema & { user?: User })[]>([]);
  const [verificationStatus, setVerificationStatus] = useState<'pending' | 'approved' | 'rejected' | ''>('');
  const [loading, setLoading] = useState(true);
  const [movieEditMode, setMovieEditMode] = useState<'add' | 'edit' | null>(null);
  const [editingMovie, setEditingMovie] = useState<Movie | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [movieSearchTerm, setMovieSearchTerm] = useState('');
  const [actorSearchTerm, setActorSearchTerm] = useState('');
  const [movieMissingPosterOnly, setMovieMissingPosterOnly] = useState(false);
  const [actorMissingAvatarOnly, setActorMissingAvatarOnly] = useState(false);
  const [actorEditMode, setActorEditMode] = useState<'add' | 'edit' | null>(null);
  const [editingActor, setEditingActor] = useState<Actor | null>(null);
  const [listPages, setListPages] = useState<Record<AdminListKey, number>>(initialAdminListPages);
  const [listPageSizes, setListPageSizes] =
    useState<Record<AdminListKey, number>>(initialAdminListPageSizes);
  
  // 订单管理相关状态
  const [allOrders, setAllOrders] = useState<AdminOrder[]>([]);
  const [orderLoading, setOrderLoading] = useState(true);
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [showOrderDetail, setShowOrderDetail] = useState(false);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  
  // 用户管理相关状态
  const [userFilter, setUserFilter] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showUserDetail, setShowUserDetail] = useState(false);
  const [userLoading, setUserLoading] = useState(true);
  
  // 影院信息管理相关状态
  const [editingCinemaInfo, setEditingCinemaInfo] = useState<Cinema | null>(null);
  const [showCinemaInfoForm, setShowCinemaInfoForm] = useState(false);
  const [cinemaInfoData, setCinemaInfoData] = useState({
    name: '',
    address: '',
    description: '',
    totalScreens: 1,
    poster: null as File | null,
  });
  
  // 影院认证详情相关状态
  const [selectedCinema, setSelectedCinema] = useState<(Cinema & { user?: User }) | null>(null);
  const [showCinemaDetail, setShowCinemaDetail] = useState(false);
  
  // 统计数据相关状态
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalMovies: 0,
    totalOrders: 0,
    totalCinemas: 0,
    pendingCinemas: 0,
    todayOrders: 0,
    todayRevenue: 0,
    monthlyRevenue: 0
  });
  
  const { user } = useAuth();
  const router = useRouter();

  const setListPage = (key: AdminListKey, page: number) => {
    setListPages((prev) => ({ ...prev, [key]: Math.max(1, page) }));
  };

  const setListPageSize = (key: AdminListKey, pageSize: number) => {
    setListPageSizes((prev) => ({ ...prev, [key]: pageSize }));
    setListPages((prev) => ({ ...prev, [key]: 1 }));
  };

  const scrollToElement = (elementId: string, delay = 100) => {
    window.setTimeout(() => {
      document.getElementById(elementId)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, delay);
  };

  const getPaginatedItems = <T,>(items: T[], key: AdminListKey): T[] => {
    const pageSize = listPageSizes[key];
    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const page = Math.min(Math.max(listPages[key], 1), totalPages);
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  };

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers();
    }
    if (activeTab === 'actors') {
      void fetchActors();
    }
    if (activeTab === 'overview') {
      fetchStats();
    }
  }, [activeTab]);

  const fetchData = useCallback(async () => {
    try {
      const [moviesRes, actorsRes, cinemasRes, ordersRes, usersRes] = await Promise.all([
        fetch('/api/movies'),
        fetch('/api/actors'),
        fetch('/api/admin/cinema-verification'),
        fetch('/api/orders'), // 获取所有订单
        fetch('/api/admin/users'), // 获取所有用户
      ]);

      if (moviesRes.ok) {
        const data = await moviesRes.json();
        setMovies(data);
      }

      if (actorsRes.ok) {
        const data = await actorsRes.json();
        setActors(Array.isArray(data) ? data : []);
      }

      if (cinemasRes.ok) {
        const data = await cinemasRes.json();
        setCinemas(data.cinemas);
      }

      let usersData: User[] = [];
      if (usersRes.ok) {
        const data = await usersRes.json();
        // 确保 data 是数组，如果不是则使用空数组
        usersData = Array.isArray(data) ? data : [];
        setAllUsers(usersData);
      }

      if (ordersRes.ok) {
        const data = await ordersRes.json();
        // 确保 data 是数组，如果不是则使用空数组
        const ordersData = Array.isArray(data) ? data : [];

        // 为每个订单添加用户信息
        const ordersWithUserInfo = (ordersData as AdminOrder[]).map((order) => ({
          ...order,
          user: usersData.find(u => u.id === order.userId)
        }));

        setAllOrders(ordersWithUserInfo);
      }
    } catch (error) {
      console.error('获取数据失败:', error);
    } finally {
      setLoading(false);
      setOrderLoading(false);
      setUserLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      router.push('/');
      return;
    }
    void fetchData();
  }, [user, router, fetchData]);

  const fetchOrders = async () => {
    setOrderLoading(true);
    try {
      const response = await fetch('/api/orders');
      if (response.ok) {
        const data = await response.json();
        // 确保 data 是数组，如果不是则使用空数组
        const ordersData = Array.isArray(data) ? data : [];
        setAllOrders(ordersData);
      }
    } catch (error) {
      console.error('获取订单列表失败:', error);
      setAllOrders([]);
    } finally {
      setOrderLoading(false);
    }
  };

  const fetchMovies = async () => {
    try {
      const response = await fetch('/api/movies');
      if (response.ok) {
        const data = await response.json();
        setMovies(data);
      }
    } catch (error) {
      console.error('获取电影列表失败:', error);
    }
  };

  const fetchActors = async () => {
    try {
      const response = await fetch('/api/actors');
      if (response.ok) {
        const data = await response.json();
        setActors(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('获取演员列表失败:', error);
    }
  };

  const handleAddMovie = async (movieData: Omit<Movie, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      const response = await fetch('/api/movies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(movieData),
      });

      if (response.ok) {
        await Promise.all([fetchMovies(), fetchActors()]);
        setMovieEditMode(null);
        setEditingMovie(null);
        scrollToElement('admin-dashboard-top', 0);
        alert('电影添加成功');
      } else {
        alert('添加电影失败');
      }
    } catch (error) {
      console.error('添加电影失败:', error);
      alert('添加电影失败');
    }
  };

  const handleEditMovie = async (movieData: Omit<Movie, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!editingMovie) return;

    try {
      const response = await fetch(`/api/movies/${editingMovie.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(movieData),
      });

      if (response.ok) {
        await Promise.all([fetchMovies(), fetchActors()]);
        setMovieEditMode(null);
        setEditingMovie(null);
        console.log('电影更新成功，海报URL:', movieData.posterUrl);
        scrollToElement('admin-dashboard-top', 0);
        
        // 不再强制刷新整个页面，只更新数据
        // 这样可以保持用户当前的操作状态，图片会通过SmartImage组件自动处理更新
        
        alert('电影更新成功！');
      } else {
        const errorData = await response.json();
        console.error('更新电影失败:', errorData);
        alert('更新电影失败: ' + (errorData.error || '未知错误'));
      }
    } catch (error) {
      console.error('更新电影失败:', error);
      alert('更新电影失败');
    }
  };

  const handleEditMovieClick = (movie: Movie) => {
    setMovieEditMode('edit');
    setEditingMovie(movie);
    
    scrollToElement('movie-edit-form');
  };

  const handleDeleteMovie = async (movieId: string) => {
    if (!confirm('确定要删除这部电影吗？')) {
      return;
    }

    try {
      const response = await fetch(`/api/movies/${movieId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        await fetchMovies();
        alert('电影删除成功');
      } else {
        alert('删除电影失败');
      }
    } catch (error) {
      console.error('删除电影失败:', error);
      alert('删除电影失败');
    }
  };

  const handleAddActor = async (actorData: Omit<Actor, 'id'>) => {
    try {
      const response = await fetch('/api/actors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(actorData),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({} as { error?: string }));
        alert(payload.error || '添加演员失败');
        return;
      }

      await Promise.all([fetchActors(), fetchMovies()]);
      setActorEditMode(null);
      setEditingActor(null);
      scrollToElement('admin-dashboard-top', 0);
      alert('演员添加成功');
    } catch (error) {
      console.error('添加演员失败:', error);
      alert('添加演员失败');
    }
  };

  const handleEditActor = async (actorData: Omit<Actor, 'id'>) => {
    if (!editingActor) {
      return;
    }

    try {
      const response = await fetch(`/api/actors/${editingActor.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(actorData),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({} as { error?: string }));
        alert(payload.error || '更新演员失败');
        return;
      }

      await Promise.all([fetchActors(), fetchMovies()]);
      setActorEditMode(null);
      setEditingActor(null);
      scrollToElement('admin-dashboard-top', 0);
      alert('演员更新成功');
    } catch (error) {
      console.error('更新演员失败:', error);
      alert('更新演员失败');
    }
  };

  const handleDeleteActor = async (actor: Actor) => {
    if (!confirm(`确定删除演员「${actor.name}」吗？删除后会同步从所有电影中移除该演员。`)) {
      return;
    }

    try {
      const response = await fetch(`/api/actors/${actor.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({} as { error?: string }));
        alert(payload.error || '删除演员失败');
        return;
      }

      await Promise.all([fetchActors(), fetchMovies()]);
      if (editingActor?.id === actor.id) {
        setActorEditMode(null);
        setEditingActor(null);
      }
      alert('演员删除成功');
    } catch (error) {
      console.error('删除演员失败:', error);
      alert('删除演员失败');
    }
  };

  const handleVerification = async (cinemaId: string, status: 'approved' | 'rejected') => {
    if (status === 'rejected' && !rejectionReason.trim()) {
      alert('拒绝审核时必须提供拒绝原因');
      return;
    }

    try {
      const response = await fetch('/api/admin/cinema-verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          cinemaId,
          status,
          rejectionReason: status === 'rejected' ? rejectionReason : undefined,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        alert(data.message);
        setRejectionReason('');
        
        // 重新获取影院列表
        const cinemasRes = await fetch('/api/admin/cinema-verification');
        if (cinemasRes.ok) {
          const data = await cinemasRes.json();
          setCinemas(data.cinemas);
        }
      } else {
        const error = await response.json();
        alert(error.error || '审核失败');
      }
    } catch (error) {
      console.error('审核失败:', error);
      alert('审核失败');
    }
  };

  // 订单相关的处理函数
  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending':
        return '待付款';
      case 'paid':
        return '已付款';
      case 'ticket_collected':
        return '已取票';
      case 'cancelled':
        return '已取消';
      case 'completed':
        return '已完成';
      default:
        return '未知状态';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'paid':
        return 'bg-blue-100 text-blue-800';
      case 'ticket_collected':
        return 'bg-green-100 text-green-800';
      case 'cancelled':
        return 'bg-red-100 text-red-800';
      case 'completed':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getUserEmail = (userId: string) => {
    const user = allUsers.find(u => u.id === userId);
    return user ? user.email : '未知用户';
  };

  const handleManualConsume = async (orderId: string) => {
    if (!confirm('确定要将这个订单标记为已取票吗？')) {
      return;
    }

    try {
      const response = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: 'ticket_collected'
        }),
      });

      if (response.ok) {
        alert('手动核销成功！');
        await fetchOrders(); // 重新获取订单列表
      } else {
        const error = await response.json();
        alert('手动核销失败: ' + (error.error || '未知错误'));
      }
    } catch (error) {
      console.error('手动核销失败:', error);
      alert('手动核销失败');
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!confirm('确定要取消这个订单吗？')) {
      return;
    }

    try {
      const response = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: 'cancelled'
        }),
      });

      if (response.ok) {
        alert('订单取消成功！');
        await fetchOrders(); // 重新获取订单列表
      } else {
        const error = await response.json();
        alert('取消订单失败: ' + (error.error || '未知错误'));
      }
    } catch (error) {
      console.error('取消订单失败:', error);
      alert('取消订单失败');
    }
  };

  const handleViewOrderDetail = (order: AdminOrder) => {
    // 确保订单包含用户信息
    const orderWithUser = {
      ...order,
      user: order.user || allUsers.find(u => u.id === order.userId)
    };
    setSelectedOrder(orderWithUser);
    setShowOrderDetail(true);
  };
  
  // 影院认证详情处理
  const handleViewCinemaDetail = (cinema: Cinema) => {
    // 查找关联的用户信息
    const cinemaUser = allUsers.find(u => u.id === cinema.userId);
    setSelectedCinema({
      ...cinema,
      user: cinemaUser
    });
    setShowCinemaDetail(true);
  };
  
  const handleCloseCinemaDetail = () => {
    setShowCinemaDetail(false);
    setSelectedCinema(null);
  };

  const handleCloseOrderDetail = () => {
    setShowOrderDetail(false);
    setSelectedOrder(null);
  };

  const handleUpdateOrderStatus = async (orderId: string, newStatus: string) => {
    if (!confirm(`确定要将订单状态更新为"${getStatusText(newStatus)}"吗？`)) {
      return;
    }

    try {
      const response = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: newStatus
        }),
      });

      if (response.ok) {
        alert('订单状态更新成功！');
        await fetchOrders(); // 重新获取订单列表
        handleCloseOrderDetail();
      } else {
        const error = await response.json();
        alert('更新失败: ' + (error.error || '未知错误'));
      }
    } catch (error) {
      console.error('更新订单状态失败:', error);
      alert('更新失败');
    }
  };

  // 用户管理相关处理函数
  const fetchUsers = async () => {
    setUserLoading(true);
    try {
      const response = await fetch('/api/admin/users');
      if (response.ok) {
        const data = await response.json();
        const usersData = Array.isArray(data) ? data : [];
        setAllUsers(usersData);
      }
    } catch (error) {
      console.error('获取用户列表失败:', error);
      setAllUsers([]);
    } finally {
      setUserLoading(false);
    }
  };

  const handleViewUserDetail = (user: User) => {
    setSelectedUser(user);
    setShowUserDetail(true);
  };

  const handleCloseUserDetail = () => {
    setShowUserDetail(false);
    setSelectedUser(null);
  };

  const handleDeactivateUser = async (targetUser: User) => {
    if (targetUser.status === 'deactivated') {
      return;
    }

    if (targetUser.id === user?.id) {
      alert('请在个人中心注销当前登录账号');
      return;
    }

    if (
      !confirm(
        `确定要注销用户「${targetUser.username}」吗？注销后该账号、邮箱和手机号可重新注册，历史订单和评论会保留为已注销用户记录。`
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/admin/users/${targetUser.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        const payload = (await response.json().catch(() => ({} as { user?: User }))) as {
          user?: User;
        };
        alert('账户注销成功！');
        await fetchUsers();
        if (payload.user) {
          setSelectedUser(payload.user);
        } else {
          handleCloseUserDetail();
        }
      } else {
        const error = await response.json();
        alert('注销失败: ' + (error.error || '未知错误'));
      }
    } catch (error) {
      console.error('注销用户失败:', error);
      alert('注销失败');
    }
  };

  // 影院信息管理相关处理函数
  const handleEditCinemaInfo = (cinema: Cinema) => {
    setEditingCinemaInfo(cinema);
    setCinemaInfoData({
      name: cinema.name || '',
      address: cinema.address || '',
      description: cinema.description || '',
      totalScreens: cinema.totalScreens || 1,
      poster: null,
    });
    setShowCinemaInfoForm(true);
  };

  const handleCloseCinemaInfoForm = () => {
    setEditingCinemaInfo(null);
    setShowCinemaInfoForm(false);
    setCinemaInfoData({
      name: '',
      address: '',
      description: '',
      totalScreens: 1,
      poster: null,
    });
  };

  const handleUpdateCinemaInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!editingCinemaInfo) return;

    try {
      const formData = new FormData();
      formData.append('cinemaId', editingCinemaInfo.id);
      formData.append('name', cinemaInfoData.name);
      formData.append('address', cinemaInfoData.address);
      formData.append('description', cinemaInfoData.description);
      formData.append('totalScreens', cinemaInfoData.totalScreens.toString());
      
      if (cinemaInfoData.poster) {
        formData.append('poster', cinemaInfoData.poster);
      }

      const response = await fetch('/api/cinema/info', {
        method: 'PUT',
        body: formData,
      });

      if (response.ok) {
        await response.json();
        alert('影院信息更新成功！');
        await fetchData(); // 重新获取数据列表
        handleCloseCinemaInfoForm();
      } else {
        const error = await response.json();
        alert('更新失败: ' + (error.error || '未知错误'));
      }
    } catch (error) {
      console.error('更新影院信息失败:', error);
      alert('更新失败');
    }
  };



  const getRoleText = (role: string) => {
    switch (role) {
      case 'admin':
        return '管理员';
      case 'cinema':
        return '影院管理员';
      case 'user':
      case 'customer':
        return '普通用户';
      default:
        return '未知角色';
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin':
        return 'bg-purple-100 text-purple-800';
      case 'cinema':
        return 'bg-blue-100 text-blue-800';
      case 'user':
      case 'customer':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getUserStatusText = (targetUser: User): string =>
    targetUser.status === 'deactivated' ? '已注销' : '正常';

  const getUserStatusColor = (targetUser: User): string =>
    targetUser.status === 'deactivated'
      ? 'bg-gray-100 text-gray-700'
      : 'bg-green-100 text-green-800';



  // 获取统计数据
  const fetchStats = async () => {
    try {
      const response = await fetch('/api/admin/stats');
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('获取统计数据失败:', error);
    }
  };

  const getActorMovieCount = (actorId: string): number =>
    movies.filter((movie) => (movie.actors || []).some((actor) => actor.id === actorId)).length;

  const isDefaultPoster = (posterUrl?: string): boolean => {
    if (!posterUrl) {
      return true;
    }
    const normalized = posterUrl.split('?')[0];
    return (
      normalized.endsWith('poster_1_1766653241303_originpost.webp') ||
      normalized.endsWith('/poster_1_1766653241303_originpost.webp')
    );
  };

  const isDefaultActorAvatar = (avatarUrl?: string): boolean => {
    if (!avatarUrl) {
      return true;
    }
    const normalized = avatarUrl.split('?')[0];
    return normalized.endsWith('origin.jpg') || normalized.endsWith('/origin.jpg');
  };

  const filteredMovies = movies.filter((movie) => {
    const keyword = movieSearchTerm.toLowerCase();
    const matchedKeyword =
      (movie.title || '').toLowerCase().includes(keyword) ||
      (movie.director || '').toLowerCase().includes(keyword) ||
      (movie.genre || '').toLowerCase().includes(keyword);

    if (!matchedKeyword) {
      return false;
    }

    if (movieMissingPosterOnly) {
      return isDefaultPoster(movie.posterUrl);
    }

    return true;
  });

  const filteredActors = actors.filter((actor) => {
    const matchedKeyword = actor.name.toLowerCase().includes(actorSearchTerm.toLowerCase());
    if (!matchedKeyword) {
      return false;
    }

    if (actorMissingAvatarOnly) {
      return isDefaultActorAvatar(actor.avatarUrl);
    }

    return true;
  });

  const filteredCinemas = cinemas.filter(
    (cinema) => !verificationStatus || cinema.verificationStatus === verificationStatus
  );

  const approvedCinemas = cinemas.filter(
    (cinema) => cinema.verificationStatus === 'approved'
  );

  const filteredOrders = allOrders.filter((order) => {
    if (orderStatusFilter && order.status !== orderStatusFilter) {
      return false;
    }

    if (!orderSearchTerm) {
      return true;
    }

    const searchLower = orderSearchTerm.toLowerCase();

    if (order.id.toLowerCase().includes(searchLower)) {
      return true;
    }

    const orderUser = order.user || allUsers.find((item) => item.id === order.userId);
    if (
      orderUser &&
      (orderUser.username.toLowerCase().includes(searchLower) ||
        orderUser.email.toLowerCase().includes(searchLower))
    ) {
      return true;
    }

    if (order.movie?.title?.toLowerCase().includes(searchLower)) {
      return true;
    }

    if (order.cinema?.name?.toLowerCase().includes(searchLower)) {
      return true;
    }

    return order.status.toLowerCase().includes(searchLower);
  });

  const filteredUsers = allUsers.filter((item) => {
    const matchesSearch =
      !userFilter ||
      item.username.toLowerCase().includes(userFilter.toLowerCase()) ||
      item.email.toLowerCase().includes(userFilter.toLowerCase());
    const matchesRole =
      !userRoleFilter ||
      item.role === userRoleFilter;

    return matchesSearch && matchesRole;
  });

  const paginatedMovies = getPaginatedItems(filteredMovies, 'movies');
  const paginatedActors = getPaginatedItems(filteredActors, 'actors');
  const paginatedCinemas = getPaginatedItems(filteredCinemas, 'cinemas');
  const paginatedApprovedCinemas = getPaginatedItems(approvedCinemas, 'cinemaInfo');
  const paginatedOrders = getPaginatedItems(filteredOrders, 'orders');
  const paginatedUsers = getPaginatedItems(filteredUsers, 'users');

  if (loading) {
    return (
      <div className={`${notoSans.className} relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-amber-50 via-white to-orange-100/80 px-4`}>
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 -left-28 h-72 w-72 rounded-full bg-orange-200/35 blur-3xl" />
          <div className="absolute -bottom-20 -right-20 h-80 w-80 rounded-full bg-amber-300/25 blur-3xl" />
        </div>
        <div className="relative z-10 h-12 w-12 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />
      </div>
    );
  }

  return (
    <div className={`${notoSans.className} relative min-h-screen overflow-hidden bg-gradient-to-br from-amber-50 via-white to-orange-100/80`}>
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -left-28 h-72 w-72 rounded-full bg-orange-200/35 blur-3xl" />
        <div className="absolute top-[20%] -right-28 h-[24rem] w-[24rem] rounded-full bg-amber-300/25 blur-3xl" />
        <div className="absolute -bottom-20 left-[12%] h-80 w-80 rounded-full bg-slate-200/25 blur-3xl" />
      </div>
      <div className="relative z-10 mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div id="admin-dashboard-top" className={`${panelClass} mb-8 scroll-mt-24`}>
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className={`${notoSerif.className} text-3xl text-slate-900`}>管理员后台</h1>
            <p className="mt-2 text-sm text-slate-600">统一管理电影、演员、影院审核、订单与用户数据。</p>
          </div>
          <div className="rounded-md bg-orange-50 px-3 py-1.5 text-xs text-orange-700">角色：系统管理员</div>
        </div>
      </div>

      {/* 标签页 */}
      <div className={`${panelCompactClass} mb-8 p-2`}>
        <nav className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab('overview')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'overview'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
            }`}
          >
            概览
          </button>
          <button
            onClick={() => setActiveTab('movies')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'movies'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
            }`}
          >
            电影管理
          </button>
          <button
            onClick={() => setActiveTab('actors')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'actors'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
            }`}
          >
            演员管理
          </button>
          <button
            onClick={() => setActiveTab('cinemas')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'cinemas'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
            }`}
          >
            影院管理
          </button>
          <button
            onClick={() => setActiveTab('cinema-info')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'cinema-info'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
            }`}
          >
            影院信息管理
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'orders'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
            }`}
          >
            订单管理
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'users'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
            }`}
          >
            用户管理
          </button>
        </nav>
      </div>

      {/* 内容区域 */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>数据概览</h2>
          
          {/* 统计卡片 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className={panelClass}>
              <div className="flex items-center">
                <div className="p-3 bg-blue-100 rounded-full">
                  <svg className="h-6 w-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-slate-600">总用户数</p>
                  <p className="text-2xl font-bold text-slate-900">{stats.totalUsers}</p>
                </div>
              </div>
            </div>
            
            <div className={panelClass}>
              <div className="flex items-center">
                <div className="p-3 bg-green-100 rounded-full">
                  <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4v16M17 4v16M3 8h4m10 0h4M3 16h4m10 0h4" />
                  </svg>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-slate-600">总电影数</p>
                  <p className="text-2xl font-bold text-slate-900">{stats.totalMovies}</p>
                </div>
              </div>
            </div>
            
            <div className={panelClass}>
              <div className="flex items-center">
                <div className="p-3 bg-purple-100 rounded-full">
                  <svg className="h-6 w-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-slate-600">总订单数</p>
                  <p className="text-2xl font-bold text-slate-900">{stats.totalOrders}</p>
                </div>
              </div>
            </div>
            
            <div className={panelClass}>
              <div className="flex items-center">
                <div className="p-3 bg-orange-100 rounded-full">
                  <svg className="h-6 w-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-slate-600">总影院数</p>
                  <p className="text-2xl font-bold text-slate-900">{stats.totalCinemas}</p>
                </div>
              </div>
            </div>
          </div>

          {/* 第二行统计卡片 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className={panelClass}>
              <div className="flex items-center">
                <div className="p-3 bg-yellow-100 rounded-full">
                  <svg className="h-6 w-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-slate-600">待审核影院</p>
                  <p className="text-2xl font-bold text-slate-900">{stats.pendingCinemas}</p>
                </div>
              </div>
            </div>
            
            <div className={panelClass}>
              <div className="flex items-center">
                <div className="p-3 bg-indigo-100 rounded-full">
                  <svg className="h-6 w-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-slate-600">今日订单</p>
                  <p className="text-2xl font-bold text-slate-900">{stats.todayOrders}</p>
                </div>
              </div>
            </div>
            
            <div className={panelClass}>
              <div className="flex items-center">
                <div className="p-3 bg-green-100 rounded-full">
                  <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                  </svg>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-slate-600">今日收入</p>
                  <p className="text-2xl font-bold text-slate-900">¥{stats.todayRevenue}</p>
                </div>
              </div>
            </div>
            
            <div className={panelClass}>
              <div className="flex items-center">
                <div className="p-3 bg-blue-100 rounded-full">
                  <svg className="h-6 w-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-slate-600">本月收入</p>
                  <p className="text-2xl font-bold text-slate-900">¥{stats.monthlyRevenue}</p>
                </div>
              </div>
            </div>
          </div>

          {/* 快速操作 */}
          <div className={panelClass}>
            <h3 className={`${notoSerif.className} mb-4 text-xl text-slate-900`}>快速操作</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <button
                onClick={() => setActiveTab('movies')}
                className="rounded-xl border border-slate-200/80 bg-white/85 p-4 text-center transition hover:-translate-y-0.5 hover:border-orange-200 hover:bg-orange-50/70"
              >
                <svg className="h-8 w-8 mx-auto mb-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4v16M17 4v16M3 8h4m10 0h4M3 16h4m10 0h4" />
                </svg>
                <div className="text-sm font-medium text-slate-900">添加电影</div>
              </button>
              
              <button
                onClick={() => setActiveTab('cinemas')}
                className="rounded-xl border border-slate-200/80 bg-white/85 p-4 text-center transition hover:-translate-y-0.5 hover:border-orange-200 hover:bg-orange-50/70"
              >
                <svg className="h-8 w-8 mx-auto mb-2 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div className="text-sm font-medium text-slate-900">审核影院</div>
              </button>
              
              <button
                onClick={() => setActiveTab('orders')}
                className="rounded-xl border border-slate-200/80 bg-white/85 p-4 text-center transition hover:-translate-y-0.5 hover:border-orange-200 hover:bg-orange-50/70"
              >
                <svg className="h-8 w-8 mx-auto mb-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                <div className="text-sm font-medium text-slate-900">管理订单</div>
              </button>
              
              <button
                onClick={() => setActiveTab('users')}
                className="rounded-xl border border-slate-200/80 bg-white/85 p-4 text-center transition hover:-translate-y-0.5 hover:border-orange-200 hover:bg-orange-50/70"
              >
                <svg className="h-8 w-8 mx-auto mb-2 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                </svg>
                <div className="text-sm font-medium text-slate-900">管理用户</div>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'movies' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>电影管理</h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-64">
                <input
                  type="text"
                  placeholder="搜索电影名称、导演、类型..."
                  value={movieSearchTerm}
                  onChange={(e) => {
                    setMovieSearchTerm(e.target.value);
                    setListPage('movies', 1);
                  }}
                  className={`${inputClass} placeholder:text-slate-500`}
                />
              </div>
              <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={movieMissingPosterOnly}
                  onChange={(event) => {
                    setMovieMissingPosterOnly(event.target.checked);
                    setListPage('movies', 1);
                  }}
                />
                仅看缺海报
              </label>
              <button
                onClick={() => {
                  if (movieEditMode) {
                    // 如果当前正在编辑，则取消编辑
                    setMovieEditMode(null);
                    setEditingMovie(null);
                  } else {
                    // 如果没有编辑界面，则打开添加界面
                    setMovieEditMode('add');
                    setEditingMovie(null);
                    // 延迟滚动到编辑表单
                    scrollToElement('movie-edit-form');
                  }
                }}
                className={primaryButtonClass}
              >
                {movieEditMode ? '取消' : '添加电影'}
              </button>
            </div>
          </div>

          {movieEditMode && (
            <div id="movie-edit-form" className={`${panelClass} mb-6 scroll-mt-24`}>
              <AddMovieForm 
                onSubmit={movieEditMode === 'add' ? handleAddMovie : handleEditMovie} 
                onCancel={() => {
                  setMovieEditMode(null);
                  setEditingMovie(null);
                }}
                initialData={editingMovie || undefined}
                isEdit={movieEditMode === 'edit'}
                actorOptions={actors}
              />
            </div>
          )}

          <div className={tableWrapClass}>
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    电影名称
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    类型
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    导演
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    评分
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    票房
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    状态
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {paginatedMovies.map((movie) => (
                  <tr key={movie.id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-10 w-10">
                          <SmartImage 
                            src={movie.posterUrl}
                            alt=""
                            className="h-10 w-10 rounded-full"
                            type="poster"
                          />
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">{movie.title}</div>
                          {isDefaultPoster(movie.posterUrl) && (
                            <div className="text-xs text-orange-600 mt-0.5">缺海报</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {movie.genre || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {movie.director || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <span className="text-yellow-400">★</span>{' '}
                      {movie.rating > 0 ? movie.rating : '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatBoxOffice(movie.boxOffice, { zeroText: '-' })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        movie.status === 'now_playing' 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {movie.status === 'now_playing' ? '正在热映' : '即将上映'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <button 
                        onClick={() => handleEditMovieClick(movie)}
                        className="text-indigo-600 hover:text-indigo-900 mr-4"
                      >
                        编辑
                      </button>
                      <button 
                        onClick={() => handleDeleteMovie(movie.id)}
                        className="text-red-600 hover:text-red-900"
                      >
                        删除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredMovies.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                没有找到匹配的电影
              </div>
            )}
            <PaginationControls
              total={filteredMovies.length}
              page={listPages.movies}
              pageSize={listPageSizes.movies}
              itemName="部电影"
              onPageChange={(page) => setListPage('movies', page)}
              onPageSizeChange={(pageSize) => setListPageSize('movies', pageSize)}
            />
          </div>
        </div>
      )}

      {activeTab === 'actors' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>演员管理</h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-64">
                <input
                  type="text"
                  placeholder="搜索演员姓名..."
                  value={actorSearchTerm}
                  onChange={(event) => {
                    setActorSearchTerm(event.target.value);
                    setListPage('actors', 1);
                  }}
                  className={`${inputClass} placeholder:text-slate-500`}
                />
              </div>
              <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={actorMissingAvatarOnly}
                  onChange={(event) => {
                    setActorMissingAvatarOnly(event.target.checked);
                    setListPage('actors', 1);
                  }}
                />
                仅看缺头像
              </label>
              <button
                onClick={() => {
                  if (actorEditMode) {
                    setActorEditMode(null);
                    setEditingActor(null);
                  } else {
                    setActorEditMode('add');
                    setEditingActor(null);
                    scrollToElement('actor-edit-form');
                  }
                }}
                className={primaryButtonClass}
              >
                {actorEditMode ? '取消' : '添加演员'}
              </button>
            </div>
          </div>

          {actorEditMode && (
            <div id="actor-edit-form" className={`${panelClass} mb-6 scroll-mt-24`}>
              <ActorForm
                key={editingActor?.id || 'new'}
                onSubmit={actorEditMode === 'add' ? handleAddActor : handleEditActor}
                onCancel={() => {
                  setActorEditMode(null);
                  setEditingActor(null);
                }}
                initialData={editingActor || undefined}
                isEdit={actorEditMode === 'edit'}
              />
            </div>
          )}

          <div className={tableWrapClass}>
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    演员
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    简介
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    参演电影数
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {paginatedActors.map((actor) => (
                    <tr key={actor.id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10">
                            <SmartImage
                              src={actor.avatarUrl}
                              alt={actor.name}
                              className="h-10 w-10 rounded-full object-cover"
                              type="actor"
                            />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900">{actor.name}</div>
                            <div className="text-xs text-gray-500">ID: {actor.id}</div>
                            {isDefaultActorAvatar(actor.avatarUrl) && (
                              <div className="text-xs text-orange-600 mt-0.5">缺头像</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-700 max-w-md">
                          {actor.bio?.trim() ? (
                            <span className="line-clamp-2">{actor.bio}</span>
                          ) : (
                            <span className="text-gray-400">暂无简介</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="text-sm text-gray-900">{getActorMovieCount(actor.id)}</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <button
                          onClick={() => {
                            setActorEditMode('edit');
                            setEditingActor(actor);
                            scrollToElement('actor-edit-form');
                          }}
                          className="text-blue-600 hover:text-blue-900 mr-4"
                        >
                          编辑
                        </button>
                        <button
                          onClick={() => void handleDeleteActor(actor)}
                          className="text-red-600 hover:text-red-900"
                        >
                          删除
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {filteredActors.length === 0 && (
              <div className="text-center py-8 text-gray-500">暂无演员数据</div>
            )}
            <PaginationControls
              total={filteredActors.length}
              page={listPages.actors}
              pageSize={listPageSizes.actors}
              itemName="位演员"
              onPageChange={(page) => setListPage('actors', page)}
              onPageSizeChange={(pageSize) => setListPageSize('actors', pageSize)}
            />
          </div>
        </div>
      )}

      {activeTab === 'cinemas' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>影院认证审核</h2>
            <select
              value={verificationStatus}
              onChange={(e) => {
                setVerificationStatus(
                  e.target.value as '' | 'pending' | 'approved' | 'rejected'
                );
                setListPage('cinemas', 1);
              }}
              className={selectClass}
            >
              <option value="">全部状态</option>
              <option value="pending">待审核</option>
              <option value="approved">已通过</option>
              <option value="rejected">已拒绝</option>
            </select>
          </div>

          <div className={tableWrapClass}>
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    影院信息
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    认证状态
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    申请时间
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {paginatedCinemas.map((cinema) => (
                  <tr key={cinema.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-12 w-12">
                          <SmartImage 
                            src={cinema.avatarUrl}
                            alt=""
                            className="h-12 w-12 rounded-lg object-cover"
                            type="cinema"
                          />
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">{cinema.name}</div>
                          <div className="text-sm text-gray-500">{cinema.address}</div>
                          <div className="text-sm text-gray-500">{cinema.phone}</div>
                          {cinema.user && (
                            <div className="text-xs text-gray-400 mt-1">
                              {cinema.user.id ? (
                                <>
                                  <Link
                                    href={`/users/${cinema.user.id}`}
                                    className="text-blue-600 hover:text-blue-800 hover:underline"
                                  >
                                    {cinema.user.username}
                                  </Link>
                                  {' '}
                                  ({cinema.user.email})
                                </>
                              ) : (
                                `${cinema.user.username} (${cinema.user.email})`
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        cinema.verificationStatus === 'pending' 
                          ? 'bg-yellow-100 text-yellow-800' 
                          : cinema.verificationStatus === 'approved'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {cinema.verificationStatus === 'pending' ? '待审核' : 
                         cinema.verificationStatus === 'approved' ? '已通过' : '已拒绝'}
                      </span>
                      {cinema.verificationStatus === 'rejected' && cinema.verificationData?.rejectionReason && (
                        <div className="text-xs text-red-600 mt-1 truncate max-w-xs">
                          {cinema.verificationData.rejectionReason}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {new Date(cinema.createdAt).toLocaleString('zh-CN')}
                    </td>
                    <td className="px-6 py-4 text-sm font-medium">
                      <button
                        onClick={() => handleViewCinemaDetail(cinema)}
                        className="text-blue-600 hover:text-blue-900"
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            
            {filteredCinemas.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                暂无符合条件的认证申请
              </div>
            )}
            <PaginationControls
              total={filteredCinemas.length}
              page={listPages.cinemas}
              pageSize={listPageSizes.cinemas}
              itemName="家影院"
              onPageChange={(page) => setListPage('cinemas', page)}
              onPageSizeChange={(pageSize) => setListPageSize('cinemas', pageSize)}
            />
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>订单管理</h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-72">
                <input
                  type="text"
                  placeholder="搜索订单号、用户、电影、影院..."
                  value={orderSearchTerm}
                  onChange={(e) => {
                    setOrderSearchTerm(e.target.value);
                    setListPage('orders', 1);
                  }}
                  className={inputClass}
                />
              </div>
              <select
                value={orderStatusFilter}
                onChange={(e) => {
                  setOrderStatusFilter(e.target.value);
                  setListPage('orders', 1);
                }}
                className={selectClass}
              >
                <option value="">全部订单</option>
                <option value="pending">待付款</option>
                <option value="paid">已付款</option>
                <option value="ticket_collected">已取票</option>
                <option value="cancelled">已取消</option>
              </select>
            </div>
          </div>

          {orderLoading ? (
            <div className="flex justify-center items-center py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />
            </div>
          ) : (
            <div className={`${panelCompactClass} overflow-x-auto`}>
              <table className="min-w-full min-w-[1320px] divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      订单号
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      用户
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      电影
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      影院
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      场次信息
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      座位
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      总价
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      状态
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      创建时间
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {paginatedOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="px-6 py-4 text-sm font-medium text-gray-900 break-all max-w-[200px]">
                        {order.id}
                      </td>
                      <td className="px-6 py-4 align-top">
                        <div className="text-sm font-medium text-gray-900 break-all max-w-[220px]">
                          {order.userId ? (
                            <Link
                              href={`/users/${order.userId}`}
                              className="text-blue-600 hover:text-blue-800 hover:underline"
                            >
                              {order.userId}
                            </Link>
                          ) : (
                            '未知用户'
                          )}
                        </div>
                        <div className="text-sm text-gray-500 break-all max-w-[220px]">
                          {getUserEmail(order.userId)}
                        </div>
                      </td>
                      <td className="px-6 py-4 align-top">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10">
                            <SmartImage 
                              src={order.movie?.posterUrl}
                              alt=""
                              className="h-10 w-10 rounded"
                              type="poster"
                            />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900 whitespace-normal break-words max-w-[260px]">
                              {order.movie?.title || '未知电影'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900 whitespace-normal break-words max-w-[220px] align-top">
                        {order.cinema?.name || '未知影院'}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500 whitespace-normal align-top">
                        <div>
                          {order.screening?.startTime
                            ? new Date(order.screening.startTime).toLocaleString('zh-CN', {
                                month: '2-digit',
                                day: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit'
                              })
                            : '-'}
                        </div>
                        <div className="text-xs text-gray-600">
                          {order.screening?.screenNumber}号厅
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500 whitespace-normal break-words max-w-[260px] align-top">
                        {order.seats.length > 0 ? (
                          <div className="leading-6">
                            {order.seats.map((seat, index) => (
                              <span key={seat.id}>
                                {seat.row}{seat.number}座
                                {index < order.seats.length - 1 && ', '}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-gray-600">座位信息加载中...</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        ¥{order.totalPrice}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(order.status)}`}>
                          {getStatusText(order.status)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {new Date(order.createdAt).toLocaleString('zh-CN')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                        <button
                          onClick={() => handleViewOrderDetail(order)}
                          className="text-blue-600 hover:text-blue-900 text-sm"
                        >
                          查看详情
                        </button>
                        {order.status === 'paid' && (
                          <button
                            onClick={() => handleManualConsume(order.id)}
                            className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
                          >
                            手动核销
                          </button>
                        )}
                        {order.status === 'ticket_collected' && (
                          <button
                            onClick={() => handleUpdateOrderStatus(order.id, 'completed')}
                            className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
                          >
                            标记完成
                          </button>
                        )}
                        {order.status === 'completed' && (
                          <span className="text-gray-600 text-sm">已完成</span>
                        )}
                        {order.status === 'pending' && (
                          <button
                            onClick={() => handleCancelOrder(order.id)}
                            className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
                          >
                            取消订单
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              
              {filteredOrders.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  {allOrders.length === 0 ? '暂无订单数据' : '没有找到匹配的订单'}
                </div>
              )}
              <PaginationControls
                total={filteredOrders.length}
                page={listPages.orders}
                pageSize={listPageSizes.orders}
                itemName="个订单"
                onPageChange={(page) => setListPage('orders', page)}
                onPageSizeChange={(pageSize) => setListPageSize('orders', pageSize)}
              />
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>用户管理</h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-72">
                <input
                  type="text"
                  placeholder="搜索用户名或邮箱..."
                  value={userFilter}
                  onChange={(e) => {
                    setUserFilter(e.target.value);
                    setListPage('users', 1);
                  }}
                  className={inputClass}
                />
              </div>
              <select
                value={userRoleFilter}
                onChange={(e) => {
                  setUserRoleFilter(e.target.value);
                  setListPage('users', 1);
                }}
                className={selectClass}
              >
                <option value="">全部角色</option>
                <option value="admin">管理员</option>
                <option value="cinema">影院管理员</option>
                <option value="customer">普通用户</option>
              </select>
            </div>
          </div>

          {userLoading ? (
            <div className="flex justify-center items-center py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />
            </div>
          ) : (
            <div className={tableWrapClass}>
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      用户信息
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      联系方式
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      角色
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      状态
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      注册时间
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {paginatedUsers.map((user) => (
                    <tr key={user.id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10">
                            <SmartImage 
                              src={user.avatarUrl}
                              alt=""
                              className="h-10 w-10 rounded-full"
                              type="actor"
                            />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900">
                              <Link
                                href={`/users/${user.id}`}
                                className="text-blue-600 hover:text-blue-800 hover:underline"
                              >
                                {user.username}
                              </Link>
                            </div>
                            <div className="text-sm text-gray-700">
                              ID: {user.id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{user.email}</div>
                        <div className="text-sm text-gray-700">{user.phone}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getRoleColor(user.role)}`}>
                          {getRoleText(user.role)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getUserStatusColor(user)}`}>
                          {getUserStatusText(user)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {new Date(user.createdAt).toLocaleString('zh-CN')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <button
                          onClick={() => handleViewUserDetail(user)}
                          className="text-blue-600 hover:text-blue-900 mr-4"
                        >
                          查看详情
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              
              {filteredUsers.length === 0 && (
                <div className="text-center py-8 text-gray-700">
                  {allUsers.length === 0 ? '暂无用户数据' : '没有找到匹配的用户'}
                </div>
              )}
              <PaginationControls
                total={filteredUsers.length}
                page={listPages.users}
                pageSize={listPageSizes.users}
                itemName="个用户"
                onPageChange={(page) => setListPage('users', page)}
                onPageSizeChange={(pageSize) => setListPageSize('users', pageSize)}
              />
            </div>
          )}
        </div>
      )}

      {/* 订单详情模态框 */}
      {showOrderDetail && selectedOrder && (
        <div className={modalOverlayClass}>
          <div className={`${modalCardClass} max-h-screen max-w-2xl overflow-y-auto`}>
            <div className="flex justify-between items-center mb-4">
              <h3 className={`${notoSerif.className} text-2xl text-slate-900`}>订单详情</h3>
              <button
                onClick={handleCloseOrderDetail}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>
            
            <div className="space-y-4">
              {/* 订单基本信息 */}
              <div className="border-b pb-4">
                <h4 className="font-medium text-gray-900 mb-2">订单信息</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-700">订单号：</span>
                    <span className="font-medium text-gray-900">{selectedOrder.id}</span>
                  </div>
                  <div>
                    <span className="text-gray-700">创建时间：</span>
                    <span className="font-medium text-gray-900">{new Date(selectedOrder.createdAt).toLocaleString('zh-CN')}</span>
                  </div>
                  <div>
                    <span className="text-gray-700">订单状态：</span>
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(selectedOrder.status)}`}>
                      {getStatusText(selectedOrder.status)}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-700">总价：</span>
                    <span className="font-medium text-red-600">¥{selectedOrder.totalPrice}</span>
                  </div>
                </div>
              </div>

              {/* 用户信息 */}
              <div className="border-b pb-4">
                <h4 className="font-medium text-gray-900 mb-2">用户信息</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-700">用户ID：</span>
                    <span className="font-medium text-gray-900">
                      {selectedOrder.user?.id || selectedOrder.userId ? (
                        <Link
                          href={`/users/${selectedOrder.user?.id || selectedOrder.userId}`}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {selectedOrder.user?.id || selectedOrder.userId}
                        </Link>
                      ) : (
                        '未知'
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-700">邮箱：</span>
                    <span className="font-medium text-gray-900">{selectedOrder.user?.email || '未知'}</span>
                  </div>
                  <div>
                    <span className="text-gray-700">用户名：</span>
                    <span className="font-medium text-gray-900">
                      {selectedOrder.user?.id || selectedOrder.userId ? (
                        <Link
                          href={`/users/${selectedOrder.user?.id || selectedOrder.userId}`}
                          className="text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {selectedOrder.user?.username || '未知'}
                        </Link>
                      ) : (
                        selectedOrder.user?.username || '未知'
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-700">电话：</span>
                    <span className="font-medium text-gray-900">{selectedOrder.user?.phone || '未知'}</span>
                  </div>
                </div>
              </div>

              {/* 电影信息 */}
              <div className="border-b pb-4">
                <h4 className="font-medium text-gray-900 mb-2">电影信息</h4>
                <div className="flex items-center space-x-4">
                  <div className="flex-shrink-0 h-16 w-16">
                    <SmartImage 
                      src={selectedOrder.movie?.posterUrl}
                      alt=""
                      className="h-16 w-16 rounded"
                      type="poster"
                    />
                  </div>
                  <div className="text-sm">
                    <div className="font-medium text-gray-900">{selectedOrder.movie?.title || '未知电影'}</div>
                    <div className="text-gray-700">{selectedOrder.movie?.genre}</div>
                    <div className="text-gray-700">导演：{selectedOrder.movie?.director}</div>
                  </div>
                </div>
              </div>

              {/* 影院信息 */}
              <div className="border-b pb-4">
                <h4 className="font-medium text-gray-900 mb-2">影院信息</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-700">影院名称：</span>
                    <span className="font-medium text-gray-900">{selectedOrder.cinema?.name || '未知影院'}</span>
                  </div>
                  <div>
                    <span className="text-gray-700">影院地址：</span>
                    <span className="font-medium text-gray-900">{selectedOrder.cinema?.address || '未知地址'}</span>
                  </div>
                </div>
              </div>

              {/* 场次信息 */}
              <div className="border-b pb-4">
                <h4 className="font-medium text-gray-900 mb-2">场次信息</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-700">放映时间：</span>
                    <span className="font-medium text-gray-900">
                      {selectedOrder.screening?.startTime
                        ? new Date(selectedOrder.screening.startTime).toLocaleString('zh-CN')
                        : '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-700">影厅：</span>
                    <span className="font-medium text-gray-900">{selectedOrder.screening?.screenNumber}号厅</span>
                  </div>
                  <div>
                    <span className="text-gray-700">座位：</span>
                    <span className="font-medium text-gray-900">
                      {selectedOrder.seats.map((seat, index: number) => (
                        <span key={seat.id}>
                          {seat.row}{seat.number}座
                          {index < selectedOrder.seats.length - 1 && ', '}
                        </span>
                      ))}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-700">座位数：</span>
                    <span className="font-medium text-gray-900">{selectedOrder.seats.length}个</span>
                  </div>
                </div>
              </div>

              {/* 操作按钮 */}
              <div className="flex justify-end space-x-2">
                <button
                  onClick={handleCloseOrderDetail}
                  className={secondaryButtonClass}
                >
                  关闭
                </button>
                {selectedOrder.status === 'pending' && (
                  <button
                    onClick={() => handleUpdateOrderStatus(selectedOrder.id, 'cancelled')}
                    className="px-4 py-2 bg-rose-600 text-white rounded hover:bg-rose-700"
                  >
                    取消订单
                  </button>
                )}
                {selectedOrder.status === 'paid' && (
                  <>
                    <button
                      onClick={() => handleUpdateOrderStatus(selectedOrder.id, 'ticket_collected')}
                      className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
                    >
                      确认核销
                    </button>
                    <button
                      onClick={() => handleUpdateOrderStatus(selectedOrder.id, 'cancelled')}
                      className="px-4 py-2 bg-rose-600 text-white rounded hover:bg-rose-700"
                    >
                      取消订单
                    </button>
                  </>
                )}
                {selectedOrder.status === 'ticket_collected' && (
                  <button
                    onClick={() => handleUpdateOrderStatus(selectedOrder.id, 'completed')}
                    className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                  >
                    标记完成
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 影院认证详情模态框 */}
      {showCinemaDetail && selectedCinema && (
        <div className={modalOverlayClass}>
          <div className={`${modalCardClass} max-h-screen max-w-4xl overflow-y-auto`}>
            <div className="flex justify-between items-center mb-4">
              <h3 className={`${notoSerif.className} text-2xl text-slate-900`}>影院认证详情</h3>
              <button
                onClick={handleCloseCinemaDetail}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>
            
            <div className="space-y-6">
              {/* 影院基本信息 */}
              <div className="border-b pb-4">
                <h4 className="font-medium text-gray-900 mb-3">影院基本信息</h4>
                <div className="flex items-start space-x-4">
                  <div className="flex-shrink-0">
                    <SmartImage 
                      src={selectedCinema.avatarUrl}
                      alt={selectedCinema.name}
                      className="w-32 h-40 object-cover rounded-lg"
                      type="poster"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-gray-700">影院名称：</span>
                        <span className="font-medium text-gray-900">{selectedCinema.name}</span>
                      </div>
                      <div>
                        <span className="text-gray-700">影院地址：</span>
                        <span className="font-medium text-gray-900">{selectedCinema.address}</span>
                      </div>
                      <div>
                        <span className="text-gray-700">联系电话：</span>
                        <span className="font-medium text-gray-900">{selectedCinema.phone}</span>
                      </div>
                      <div>
                        <span className="text-gray-700">影厅数量：</span>
                        <span className="font-medium text-gray-900">{selectedCinema.totalScreens}个</span>
                      </div>
                      {selectedCinema.description && (
                        <div className="col-span-2">
                          <span className="text-gray-700">影院描述：</span>
                          <span className="font-medium text-gray-900">{selectedCinema.description}</span>
                        </div>
                      )}
                      <div>
                        <span className="text-gray-700">申请时间：</span>
                        <span className="font-medium text-gray-900">{new Date(selectedCinema.createdAt).toLocaleString('zh-CN')}</span>
                      </div>
                      <div>
                        <span className="text-gray-700">认证状态：</span>
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                          selectedCinema.verificationStatus === 'pending' 
                            ? 'bg-yellow-100 text-yellow-800' 
                            : selectedCinema.verificationStatus === 'approved'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-red-100 text-red-800'
                        }`}>
                          {selectedCinema.verificationStatus === 'pending' ? '待审核' : 
                           selectedCinema.verificationStatus === 'approved' ? '已通过' : '已拒绝'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 用户信息 */}
              {selectedCinema.user && (
                <div className="border-b pb-4">
                  <h4 className="font-medium text-gray-900 mb-3">账户信息</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-gray-700">用户名：</span>
                      <span className="font-medium text-gray-900">
                        {selectedCinema.user.id ? (
                          <Link
                            href={`/users/${selectedCinema.user.id}`}
                            className="text-blue-600 hover:text-blue-800 hover:underline"
                          >
                            {selectedCinema.user.username}
                          </Link>
                        ) : (
                          selectedCinema.user.username
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-700">邮箱：</span>
                      <span className="font-medium text-gray-900">{selectedCinema.user.email}</span>
                    </div>
                    <div>
                      <span className="text-gray-700">联系电话：</span>
                      <span className="font-medium text-gray-900">{selectedCinema.user.phone}</span>
                    </div>
                    <div>
                      <span className="text-gray-700">角色：</span>
                      <span className="font-medium text-gray-900">
                        {selectedCinema.user.role === 'cinema' ? '影院管理员' : selectedCinema.user.role}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* 认证资料 */}
              {selectedCinema.verificationData && (
                <div className="border-b pb-4">
                  <h4 className="font-medium text-gray-900 mb-3">认证资料</h4>
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-gray-700">真实姓名：</span>
                        <span className="font-medium text-gray-900">{selectedCinema.verificationData.realName}</span>
                      </div>
                      <div>
                        <span className="text-gray-700">身份证号：</span>
                        <span className="font-medium text-gray-900">{selectedCinema.verificationData.idCardNumber}</span>
                      </div>
                    </div>

                    {/* 证件图片展示 */}
                    <div className="grid grid-cols-3 gap-4">
                      {selectedCinema.verificationData.idCardFrontUrl && (
                        <div>
                          <p className="text-sm text-gray-700 mb-2">身份证正面</p>
                          <div className="w-full h-48 bg-gray-100 rounded-lg overflow-hidden">
                            <SmartImage 
                              src={selectedCinema.verificationData.idCardFrontUrl}
                              alt="身份证正面"
                              className="w-full h-full object-contain"
                              type="poster"
                            />
                          </div>
                          <a 
                            href={ImageUploadUtils.getImageUrlWithTimestamp(selectedCinema.verificationData.idCardFrontUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-blue-600 hover:underline mt-2 inline-block"
                          >
                            查看大图
                          </a>
                        </div>
                      )}

                      {selectedCinema.verificationData.idCardBackUrl && (
                        <div>
                          <p className="text-sm text-gray-700 mb-2">身份证反面</p>
                          <div className="w-full h-48 bg-gray-100 rounded-lg overflow-hidden">
                            <SmartImage 
                              src={selectedCinema.verificationData.idCardBackUrl}
                              alt="身份证反面"
                              className="w-full h-full object-contain"
                              type="poster"
                            />
                          </div>
                          <a 
                            href={ImageUploadUtils.getImageUrlWithTimestamp(selectedCinema.verificationData.idCardBackUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-blue-600 hover:underline mt-2 inline-block"
                          >
                            查看大图
                          </a>
                        </div>
                      )}

                      {selectedCinema.verificationData.businessLicenseUrl && (
                        <div>
                          <p className="text-sm text-gray-700 mb-2">营业执照</p>
                          <div className="w-full h-48 bg-gray-100 rounded-lg overflow-hidden">
                            <SmartImage 
                              src={selectedCinema.verificationData.businessLicenseUrl}
                              alt="营业执照"
                              className="w-full h-full object-contain"
                              type="poster"
                            />
                          </div>
                          <a 
                            href={ImageUploadUtils.getImageUrlWithTimestamp(selectedCinema.verificationData.businessLicenseUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-blue-600 hover:underline mt-2 inline-block"
                          >
                            查看大图
                          </a>
                        </div>
                      )}
                    </div>

                    {/* 拒绝原因 */}
                    {selectedCinema.verificationStatus === 'rejected' && selectedCinema.verificationData.rejectionReason && (
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                        <p className="text-sm font-medium text-red-800 mb-1">拒绝原因</p>
                        <p className="text-sm text-red-700">{selectedCinema.verificationData.rejectionReason}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 操作按钮 */}
              <div className="flex justify-between items-center">
                <div>
                  {selectedCinema.verificationStatus === 'pending' && (
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-gray-700">
                        拒绝原因（拒绝审核时必填）
                      </label>
                      <textarea
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        rows={3}
                        placeholder="请输入拒绝原因..."
                        className={inputClass}
                      />
                    </div>
                  )}
                </div>
                <div className="flex space-x-3">
                  {selectedCinema.verificationStatus === 'pending' && (
                    <>
                      <button
                        onClick={() => handleVerification(selectedCinema.id, 'approved')}
                        className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
                      >
                        通过审核
                      </button>
                      <button
                        onClick={() => handleVerification(selectedCinema.id, 'rejected')}
                        className="px-4 py-2 bg-rose-600 text-white rounded hover:bg-rose-700"
                      >
                        拒绝审核
                      </button>
                    </>
                  )}
                  <button
                    onClick={handleCloseCinemaDetail}
                    className={secondaryButtonClass}
                  >
                    关闭
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 用户详情模态框 */}
      {showUserDetail && selectedUser && (
        <div className={modalOverlayClass}>
          <div className={`${modalCardClass} max-h-screen max-w-2xl overflow-y-auto`}>
            <div className="flex justify-between items-center mb-4">
              <h3 className={`${notoSerif.className} text-2xl text-slate-900`}>用户详情</h3>
              <button
                onClick={handleCloseUserDetail}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>
            
            <div className="space-y-4">
              {/* 基本信息 */}
              <div className="border-b pb-4">
                <h4 className="font-medium text-gray-900 mb-2">基本信息</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-700">用户ID：</span>
                    <span className="font-medium text-gray-900">
                      <Link
                        href={`/users/${selectedUser.id}`}
                        className="text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        {selectedUser.id}
                      </Link>
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-700">用户名：</span>
                    <span className="font-medium text-gray-900">
                      <Link
                        href={`/users/${selectedUser.id}`}
                        className="text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        {selectedUser.username}
                      </Link>
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-700">邮箱：</span>
                    <span className="font-medium text-gray-900">{selectedUser.email}</span>
                  </div>
                  <div>
                    <span className="text-gray-700">电话：</span>
                    <span className="font-medium text-gray-900">{selectedUser.phone}</span>
                  </div>
                  <div>
                    <span className="text-gray-700">角色：</span>
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getRoleColor(selectedUser.role)}`}>
                      {getRoleText(selectedUser.role)}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-700">状态：</span>
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getUserStatusColor(selectedUser)}`}>
                      {getUserStatusText(selectedUser)}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-700">注册时间：</span>
                    <span className="font-medium text-gray-900">{new Date(selectedUser.createdAt).toLocaleString('zh-CN')}</span>
                  </div>
                  <div>
                    <span className="text-gray-700">最后更新：</span>
                    <span className="font-medium text-gray-900">{new Date(selectedUser.updatedAt).toLocaleString('zh-CN')}</span>
                  </div>
                </div>
              </div>

              {/* 头像展示 */}
              <div className="border-b pb-4">
                <h4 className="font-medium text-gray-900 mb-2">用户头像</h4>
                <div className="flex items-center space-x-4">
                  <div className="flex-shrink-0 h-20 w-20">
                    <SmartImage 
                      src={selectedUser.avatarUrl}
                      alt=""
                      className="h-20 w-20 rounded-full"
                      type="actor"
                    />
                  </div>
                  <div className="text-sm text-gray-700">
                    头像 URL: {selectedUser.avatarUrl}
                  </div>
                </div>
              </div>

              {/* 操作按钮 */}
              <div className="flex justify-between items-center">
                <div className="flex items-center space-x-2">
                  {selectedUser.status === 'deactivated' ? (
                    <span className="text-sm text-gray-600">该账户已注销</span>
                  ) : selectedUser.id === user?.id ? (
                    <span className="text-sm text-gray-600">当前登录账号请在个人中心注销</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleDeactivateUser(selectedUser)}
                      className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100"
                    >
                      注销账户
                    </button>
                  )}
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={handleCloseUserDetail}
                    className={secondaryButtonClass}
                  >
                    关闭
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 影院信息管理 */}
      {activeTab === 'cinema-info' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <h2 className={`${notoSerif.className} text-2xl text-slate-900`}>影院信息管理</h2>
            <div className="text-sm text-slate-700">
              管理已通过认证影院的基本信息和海报
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center items-center py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />
            </div>
          ) : (
            <div className="space-y-6">
              {paginatedApprovedCinemas.map((cinema) => (
                <div key={cinema.id} className={panelClass}>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center space-x-4 mb-4">
                        {/* 影院海报 */}
                        <div className="flex-shrink-0">
                          {cinema.avatarUrl ? (
                            <SmartImage
                              src={cinema.avatarUrl}
                              alt={cinema.name || '影院海报'}
                              className="w-24 h-32 object-cover rounded"
                              type="poster"
                            />
                          ) : (
                            <div className="w-24 h-32 bg-gray-200 rounded flex items-center justify-center">
                              <span className="text-gray-500 text-sm">暂无海报</span>
                            </div>
                          )}
                        </div>

                        {/* 影院基本信息 */}
                        <div className="flex-1">
                          <h3 className="text-lg font-semibold text-gray-900 mb-2">{cinema.name || '未设置名称'}</h3>
                          <div className="grid grid-cols-2 gap-4 text-sm text-gray-700">
                            <div>
                              <span className="font-medium text-gray-900">地址：</span>
                              <span className="text-gray-800">{cinema.address || '未设置'}</span>
                            </div>
                            <div>
                              <span className="font-medium text-gray-900">电话：</span>
                              <span className="text-gray-800">{cinema.phone || '未设置'}</span>
                            </div>
                            <div>
                              <span className="font-medium text-gray-900">影厅数量：</span>
                              <span className="text-gray-800">{cinema.totalScreens || 1}个</span>
                            </div>
                            <div>
                              <span className="font-medium text-gray-900">认证联系人：</span>
                              <span className="text-gray-800">{cinema.verificationData?.realName || '未知'}</span>
                            </div>
                          </div>
                          {cinema.description && (
                            <div className="mt-2 text-sm text-gray-700">
                              <span className="font-medium text-gray-900">描述：</span>
                              <span className="text-gray-800">{cinema.description}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 操作按钮 */}
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleEditCinemaInfo(cinema)}
                        className={primaryButtonClass}
                      >
                        编辑信息
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {approvedCinemas.length === 0 && (
                <div className="text-center py-8 text-gray-700">
                  暂无已通过认证的影院
                </div>
              )}
              <PaginationControls
                total={approvedCinemas.length}
                page={listPages.cinemaInfo}
                pageSize={listPageSizes.cinemaInfo}
                itemName="家影院"
                onPageChange={(page) => setListPage('cinemaInfo', page)}
                onPageSizeChange={(pageSize) => setListPageSize('cinemaInfo', pageSize)}
              />
            </div>
          )}

          {/* 影院信息编辑表单 */}
          {showCinemaInfoForm && editingCinemaInfo && (
            <div className={modalOverlayClass}>
              <div className={`${modalCardClass} max-h-[90vh] max-w-2xl overflow-y-auto`}>
                <div className="p-6">
                  <h3 className={`${notoSerif.className} mb-4 text-2xl text-slate-900`}>编辑影院信息</h3>
                  
                  <form onSubmit={handleUpdateCinemaInfo} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-900 mb-1">影院名称</label>
                      <input
                        type="text"
                        value={cinemaInfoData.name}
                        onChange={(e) => setCinemaInfoData({...cinemaInfoData, name: e.target.value})}
                        required
                        className={inputClass}
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-900 mb-1">影院地址</label>
                      <input
                        type="text"
                        value={cinemaInfoData.address}
                        onChange={(e) => setCinemaInfoData({...cinemaInfoData, address: e.target.value})}
                        required
                        className={inputClass}
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-900 mb-1">影院描述</label>
                      <textarea
                        value={cinemaInfoData.description}
                        onChange={(e) => setCinemaInfoData({...cinemaInfoData, description: e.target.value})}
                        rows={3}
                        className={inputClass}
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-900 mb-1">影厅数量</label>
                      <input
                        type="number"
                        value={cinemaInfoData.totalScreens}
                        onChange={(e) => setCinemaInfoData({...cinemaInfoData, totalScreens: parseInt(e.target.value)})}
                        min="1"
                        required
                        className={inputClass}
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-900 mb-1">影院海报</label>
                      <FileUpload
                        accept="image/*"
                        onFileSelect={(file) => setCinemaInfoData({...cinemaInfoData, poster: file})}
                      />
                      {editingCinemaInfo.avatarUrl && (
                        <div className="mt-2">
                          <span className="text-sm text-gray-500">当前海报：</span>
                          <SmartImage
                            src={editingCinemaInfo.avatarUrl}
                            alt="当前海报"
                            className="w-20 h-24 object-cover rounded mt-1"
                            type="poster"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end space-x-2 pt-4">
                      <button
                        type="button"
                        onClick={handleCloseCinemaInfoForm}
                        className={secondaryButtonClass}
                      >
                        取消
                      </button>
                      <button
                        type="submit"
                        className={primaryButtonClass}
                      >
                        保存
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}

const DEFAULT_MOVIE_POSTER = 'poster_1_1766653241303_originpost.webp';

type MovieFormActor = {
  id: string;
  name: string;
  avatarUrl: string;
  bio?: string;
};

type MovieFormState = {
  title: string;
  description: string;
  actors: MovieFormActor[];
  director: string;
  duration: string;
  genre: string;
  releaseDate: string;
  posterUrl: string;
  trailerUrl: string;
  rating: string;
  boxOffice: string;
  status: Movie['status'];
};

const createEmptyMovieActor = (): MovieFormActor => ({
  id: '',
  name: '',
  avatarUrl: 'origin.jpg',
  bio: '',
});

const numberToMovieFormValue = (value: number | null | undefined): string => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return '';
  }

  return String(value);
};

const formValueToNumber = (value: string): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

function AddMovieForm({ 
  onSubmit, 
  onCancel,
  initialData,
  isEdit = false,
  actorOptions
}: { 
  onSubmit: (data: Omit<Movie, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onCancel: () => void;
  initialData?: Movie;
  isEdit?: boolean;
  actorOptions: Actor[];
}) {
  const [formData, setFormData] = useState<MovieFormState>({
    title: '',
    description: '',
    actors: [createEmptyMovieActor()],
    director: '',
    duration: '',
    genre: '',
    releaseDate: '',
    posterUrl: DEFAULT_MOVIE_POSTER,
    trailerUrl: '',
    rating: '',
    boxOffice: '',
    status: 'now_playing',
  });

  // 当 initialData 变化时，更新表单数据
  useEffect(() => {
    const nextFormData = initialData
      ? {
          title: initialData.title || '',
          description: initialData.description || '',
          actors:
            initialData.actors?.map((actor) => {
              const matchedById = actorOptions.find((option) => option.id === actor.id);
              const matchedByName = actorOptions.find(
                (option) =>
                  option.name.trim().toLowerCase() === actor.name.trim().toLowerCase()
              );
              const matched = matchedById || matchedByName;
              if (matched) {
                return {
                  id: matched.id,
                  name: matched.name,
                  avatarUrl: matched.avatarUrl || 'origin.jpg',
                  bio: matched.bio || '',
                };
              }
              return {
                  id: actor.id || '',
                name: actor.name,
                avatarUrl: actor.avatarUrl || 'origin.jpg',
                bio: actor.bio || '',
              };
            }) || [createEmptyMovieActor()],
          director: initialData.director || '',
          duration: numberToMovieFormValue(initialData.duration),
          genre: initialData.genre || '',
          releaseDate: initialData.releaseDate || '',
          posterUrl: initialData.posterUrl || DEFAULT_MOVIE_POSTER,
          trailerUrl: initialData.trailerUrl || '',
          rating: numberToMovieFormValue(initialData.rating),
          boxOffice: numberToMovieFormValue(initialData.boxOffice),
          status: (initialData.status || 'now_playing') as 'now_playing' | 'coming_soon',
        }
      : {
          title: '',
          description: '',
          actors: [createEmptyMovieActor()],
          director: '',
          duration: '',
          genre: '',
          releaseDate: '',
          posterUrl: DEFAULT_MOVIE_POSTER,
          trailerUrl: '',
          rating: '',
          boxOffice: '',
          status: 'now_playing' as const,
        };

    queueMicrotask(() => {
      setFormData(nextFormData);
    });
  }, [initialData, actorOptions]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    
    // 如果是上映日期或状态改变，需要进行验证
    if (name === 'releaseDate' || name === 'status') {
      const newStatus = name === 'status' ? value as 'now_playing' | 'coming_soon' : formData.status;
      const newReleaseDate = name === 'releaseDate' ? value : formData.releaseDate;
      
      // 验证日期是否符合状态要求
      const validationError = validateReleaseDate(newReleaseDate, newStatus);
      if (validationError) {
        alert(validationError);
        return; // 阻止更新
      }
    }
    
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newStatus = e.target.value as 'now_playing' | 'coming_soon';

    const validationError = validateReleaseDate(formData.releaseDate, newStatus);
    if (validationError) {
      alert(`${validationError}；也可以先清空上映日期再切换状态。`);
      return;
    }
    
    setFormData(prev => ({
      ...prev,
      status: newStatus,
    }));
  };

  // 验证上映日期是否符合状态要求
  const validateReleaseDate = (releaseDate: string, status: 'now_playing' | 'coming_soon'): string | null => {
    if (!releaseDate) return null;
    
    // 使用字符串比较避免时区问题，YYYY-MM-DD 格式可以直接比较
    const today = new Date().toISOString().split('T')[0]; // 今天 YYYY-MM-DD
    const tomorrow = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().split('T')[0]; })(); // 明天 YYYY-MM-DD
    
    if (status === 'coming_soon') {
      // 即将上映：上映日期必须从明天开始（即不能早于明天）
      if (releaseDate < tomorrow) {
        return '即将上映的电影，上映日期必须从明天开始选择';
      }
    } else if (status === 'now_playing') {
      // 正在热映：上映日期必须是今天或之前的日期
      if (releaseDate > today) {
        return '正在热映的电影，上映日期必须选择今天或之前的日期';
      }
    }
    
    return null;
  };

  // 获取日期输入框的最小值
  const getMinDate = (): string => {
    if (formData.status === 'coming_soon') {
      // 即将上映：最小日期是明天
      return (() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().split('T')[0]; })();
    } else {
      // 正在热映：不限制最小日期
      return '';
    }
  };

  // 获取日期输入框的最大值
  const getMaxDate = (): string => {
    if (formData.status === 'now_playing') {
      // 正在热映：最大日期是今天
      return new Date().toISOString().split('T')[0];
    } else {
      // 即将上映：不限制最大日期
      return '';
    }
  };

  const handleActorChange = (index: number, field: 'name' | 'avatarUrl' | 'bio', value: string) => {
    const newActors = [...formData.actors];
    newActors[index] = {
      ...newActors[index],
      [field]: value,
    };
    setFormData(prev => ({ ...prev, actors: newActors }));
  };

  const handleActorSelect = (index: number, actorId: string) => {
    const newActors = [...formData.actors];
    if (actorId === '__new__') {
      newActors[index] = createEmptyMovieActor();
      setFormData((prev) => ({ ...prev, actors: newActors }));
      return;
    }

    const selected = actorOptions.find((actor) => actor.id === actorId);
    if (!selected) {
      return;
    }

    newActors[index] = {
      id: selected.id,
      name: selected.name,
      avatarUrl: selected.avatarUrl || 'origin.jpg',
      bio: selected.bio || '',
    };
    setFormData((prev) => ({ ...prev, actors: newActors }));
  };

  const addActor = () => {
    setFormData(prev => ({ 
      ...prev, 
      actors: [...prev.actors, createEmptyMovieActor()]
    }));
  };

  const removeActor = (index: number) => {
    setFormData(prev => ({
      ...prev,
      actors: prev.actors.filter((_, i) => i !== index),
    }));
  };

  const handlePosterUpload = (fileUrl: string) => {
    setFormData(prev => ({ ...prev, posterUrl: fileUrl }));
  };

  const handleTrailerUpload = (fileUrl: string) => {
    setFormData(prev => ({ ...prev, trailerUrl: fileUrl }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = formData.title.trim();
    if (!title) {
      alert('请填写电影名称');
      return;
    }

    const releaseDateError = validateReleaseDate(formData.releaseDate, formData.status);
    if (releaseDateError) {
      alert(releaseDateError);
      return;
    }

    const normalizedActors = formData.actors
      .map((actor) => ({
        id: actor.id || '',
        name: actor.name.trim(),
        avatarUrl: actor.avatarUrl || 'origin.jpg',
        bio: actor.bio?.trim() || undefined,
      }))
      .filter((actor) => actor.name);

    const dedupedActors: Actor[] = [];
    const seen = new Set<string>();
    for (const actor of normalizedActors) {
      const key = actor.id ? `id:${actor.id}` : `name:${actor.name.toLowerCase()}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      dedupedActors.push(actor);
    }

    const payload: Omit<Movie, 'id' | 'createdAt' | 'updatedAt'> = {
      title,
      description: formData.description.trim(),
      actors: dedupedActors,
      director: formData.director.trim(),
      duration: formValueToNumber(formData.duration),
      genre: formData.genre.trim(),
      releaseDate: formData.releaseDate,
      posterUrl: formData.posterUrl || DEFAULT_MOVIE_POSTER,
      trailerUrl: formData.trailerUrl.trim(),
      rating: formValueToNumber(formData.rating),
      boxOffice: normalizeBoxOffice(formData.boxOffice),
      status: formData.status,
    };
    onSubmit(payload);
  };

  const boxOfficePreview = normalizeBoxOffice(formData.boxOffice);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <h4 className={`${notoSerif.className} text-2xl text-slate-900`}>{isEdit ? '编辑电影' : '添加新电影'}</h4>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-slate-700">电影名称</label>
          <input
            type="text"
            name="title"
            value={formData.title}
            onChange={handleChange}
            required
            placeholder="必填"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">导演（可选）</label>
          <input
            type="text"
            name="director"
            value={formData.director}
            onChange={handleChange}
            placeholder="可留空"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">类型（可选）</label>
          <input
            type="text"
            name="genre"
            value={formData.genre}
            onChange={handleChange}
            placeholder="可留空"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">时长（分钟，可选）</label>
          <input
            type="number"
            name="duration"
            value={formData.duration}
            onChange={handleChange}
            min="0"
            placeholder="可留空"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">
            上映日期（可选）
            {formData.status === 'coming_soon' && (
              <span className="ml-2 text-xs text-blue-600">(填写时需从明天开始)</span>
            )}
            {formData.status === 'now_playing' && (
              <span className="ml-2 text-xs text-green-600">(填写时选今天或之前)</span>
            )}
          </label>
          <input
            type="date"
            name="releaseDate"
            value={formData.releaseDate}
            onChange={handleChange}
            min={getMinDate()}
            max={getMaxDate()}
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">评分（管理员设置，可选）</label>
          <input
            type="number"
            step="0.1"
            name="rating"
            value={formData.rating}
            onChange={handleChange}
            min="0"
            max="10"
            placeholder="可留空"
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">票房（单位：元，可选）</label>
          <input
            type="number"
            name="boxOffice"
            value={formData.boxOffice}
            onChange={handleChange}
            min="0"
            step="0.01"
            className={`${inputClass} mt-2`}
            placeholder="可输入任意金额，例如：12345678.9"
          />
          <p className="mt-1 text-xs text-slate-500">
            {boxOfficePreview > 0 && `显示为：${formatBoxOffice(boxOfficePreview)}`}
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">海报</label>
          <FileUpload 
            type="poster" 
            onUpload={handlePosterUpload}
            currentFile={formData.posterUrl}
            maxSize={5}
            entityId={initialData?.id}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">预告片</label>
          <FileUpload 
            type="trailer" 
            onUpload={handleTrailerUpload}
            currentFile={formData.trailerUrl}
            maxSize={50}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">状态</label>
          <select
            name="status"
            value={formData.status}
            onChange={handleStatusChange}
            className={`${selectClass} mt-2`}
          >
            <option value="now_playing">正在热映</option>
            <option value="coming_soon">即将上映</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">剧情简介（可选）</label>
        <textarea
          name="description"
          value={formData.description}
          onChange={handleChange}
          rows={3}
          placeholder="可留空"
          className={`${inputClass} mt-2`}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">演员（可选）</label>
        <p className="mt-1 text-xs text-slate-500">
          可以留空；如需绑定演员，先从演员管理中选择，或选择“新演员”并填写姓名。
        </p>
        {formData.actors.map((actor, index) => (
          <div key={index} className="mt-2 rounded-xl border border-slate-200/80 bg-white/85 p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">来源</label>
                <select
                  value={actorOptions.some((option) => option.id === actor.id) ? actor.id : '__new__'}
                  onChange={(e) => handleActorSelect(index, e.target.value)}
                  className={`${selectClass} mt-2`}
                >
                  <option value="__new__">新演员（自动创建）</option>
                  {actorOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">演员姓名</label>
                <input
                  type="text"
                  value={actor.name}
                  onChange={(e) => handleActorChange(index, 'name', e.target.value)}
                  readOnly={actorOptions.some((option) => option.id === actor.id)}
                  placeholder={
                    actorOptions.some((option) => option.id === actor.id)
                      ? '已绑定演员库'
                      : '输入姓名，保存电影时自动创建'
                  }
                  className={`${inputClass} mt-2`}
                />
              </div>
            </div>
            {actorOptions.some((option) => option.id === actor.id) ? (
              <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                已选择演员库中的演员。如需修改头像或简介，请到“演员管理”编辑。
              </div>
            ) : (
              <div className="mt-3">
                <label className="block text-sm font-medium text-slate-700">演员头像（可选）</label>
                <FileUpload
                  type="actor"
                  onUpload={(fileUrl) => handleActorChange(index, 'avatarUrl', fileUrl)}
                  currentFile={actor.avatarUrl}
                  maxSize={2}
                  entityId={`new-actor-${index}`}
                />
              </div>
            )}
            {formData.actors.length > 1 && (
              <button
                type="button"
                onClick={() => removeActor(index)}
                className="mt-2 rounded-md bg-rose-600 px-3 py-1 text-sm text-white hover:bg-rose-700"
              >
                删除演员
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={addActor}
          className="mt-2 rounded-md bg-sky-600 px-4 py-2 text-white hover:bg-sky-700"
        >
          添加演员
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          className={primaryButtonClass}
        >
          保存
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-slate-300 bg-white/90 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
        >
          取消
        </button>
      </div>
    </form>
  );
}

function ActorForm({
  onSubmit,
  onCancel,
  initialData,
  isEdit = false,
}: {
  onSubmit: (data: Omit<Actor, 'id'>) => void;
  onCancel: () => void;
  initialData?: Actor;
  isEdit?: boolean;
}) {
  const [formData, setFormData] = useState<Omit<Actor, 'id'>>(() => ({
    name: initialData?.name || '',
    avatarUrl: initialData?.avatarUrl || 'origin.jpg',
    bio: initialData?.bio || '',
  }));

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const name = formData.name.trim();
    if (!name) {
      alert('演员姓名不能为空');
      return;
    }
    onSubmit({
      name,
      avatarUrl: formData.avatarUrl || 'origin.jpg',
      bio: formData.bio?.trim() || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <h4 className={`${notoSerif.className} text-2xl text-slate-900`}>{isEdit ? '编辑演员' : '添加演员'}</h4>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-slate-700">演员姓名</label>
          <input
            type="text"
            value={formData.name}
            onChange={(event) => setFormData((prev) => ({ ...prev, name: event.target.value }))}
            required
            className={`${inputClass} mt-2`}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">演员头像</label>
          <FileUpload
            type="actor"
            onUpload={(fileUrl) => setFormData((prev) => ({ ...prev, avatarUrl: fileUrl }))}
            currentFile={formData.avatarUrl}
            maxSize={2}
            entityId={initialData?.id || 'new-actor'}
          />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700">演员简介</label>
        <textarea
          rows={4}
          value={formData.bio || ''}
          onChange={(event) => setFormData((prev) => ({ ...prev, bio: event.target.value }))}
          placeholder="可选"
          className={`${inputClass} mt-2`}
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={primaryButtonClass}>
          保存
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-slate-300 bg-white/90 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
        >
          取消
        </button>
      </div>
    </form>
  );
}

