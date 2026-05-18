'use client';

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Notification } from '@/types';

const navItems = [
  { href: '/', label: '首页' },
  { href: '/movies', label: '电影' },
  { href: '/cinemas', label: '影院' },
];

const isActiveLink = (pathname: string, href: string): boolean => {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname.startsWith(href);
};

export default function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [avatarRefreshKey, setAvatarRefreshKey] = useState(0);
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const userId = user?.id;

  const fetchNotifications = useCallback(async () => {
    if (!userId) {
      return;
    }

    try {
      const response = await fetch('/api/notifications');
      if (response.ok) {
        const data = (await response.json()) as Notification[];
        setNotifications(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('获取通知失败:', error);
    }
  }, [userId]);

  useEffect(() => {
    if (userId) {
      return;
    }
    queueMicrotask(() => {
      setNotifications([]);
      setShowNotifications(false);
    });
  }, [userId]);

  useEffect(() => {
    if (!userId) return;

    queueMicrotask(() => {
      void fetchNotifications();
      setAvatarRefreshKey((prev) => prev + 1);
    });

    const interval = setInterval(() => {
      void fetchNotifications();
    }, 30000);
    return () => clearInterval(interval);
  }, [userId, fetchNotifications]);

  useEffect(() => {
    if (!showNotifications || !userId) return;
    queueMicrotask(() => {
      void fetchNotifications();
    });
  }, [showNotifications, userId, fetchNotifications]);

  useEffect(() => {
    if (!userId) return;

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        void fetchNotifications();
      }
    };

    const handleFocus = () => {
      void fetchNotifications();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [userId, fetchNotifications]);

  const markAsRead = async (notificationId: string) => {
    try {
      const response = await fetch(`/api/notifications/${notificationId}/read`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ read: true }),
      });

      if (response.ok) {
        setNotifications((prev) =>
          prev.map((item) => (item.id === notificationId ? { ...item, isRead: true } : item))
        );
      }
    } catch (error) {
      console.error('标记通知已读失败:', error);
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    setShowNotifications(false);
    if (notification.relatedOrderId) {
      router.push(`/orders?expand=${notification.relatedOrderId}`);
    } else {
      router.push('/notifications');
    }
  };

  const handleNotificationHover = async (notification: Notification) => {
    if (!notification.isRead) {
      await markAsRead(notification.id);
    }
  };

  const unreadCount = useMemo(() => notifications.filter((item) => !item.isRead).length, [notifications]);

  const handleLogout = () => {
    logout();
    setNotifications([]);
    setIsMenuOpen(false);
    window.location.href = '/login';
  };

  const getSafeTimestamp = (updatedAt: Date | string | number | undefined): number => {
    if (!updatedAt) return avatarRefreshKey;
    const time = new Date(updatedAt).getTime();
    return Number.isFinite(time) ? time : avatarRefreshKey;
  };

  const getRoleText = (role: string) => {
    if (role === 'admin') return '管理员';
    if (role === 'cinema') return '影院';
    return '游客';
  };

  const getAvatarSrc = () => {
    if (!user?.avatarUrl || user.avatarUrl === 'origin.jpg') {
      return '/api/static/origin.jpg';
    }
    return `/api/uploads${user.avatarUrl}?t=${getSafeTimestamp(user.updatedAt)}`;
  };

  const renderAvatar = (sizeClass: string) => {
    if (!user) return null;

    if (user.avatarUrl) {
      return (
        <img
          key={`avatar-${avatarRefreshKey}-${sizeClass}`}
          src={getAvatarSrc()}
          alt={user.username}
          className={`${sizeClass} rounded-full object-cover border border-gray-300`}
          onError={(event) => {
            const target = event.currentTarget;
            target.onerror = null;
            target.src = '/api/static/origin.jpg';
          }}
        />
      );
    }

    return (
      <div
        className={`${sizeClass} flex items-center justify-center rounded-full bg-purple-500 text-sm font-bold text-white`}
      >
        {user.username.charAt(0).toUpperCase()}
      </div>
    );
  };

  return (
    <nav className="sticky top-0 z-50 bg-[#392f59] text-white shadow-lg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="text-xl font-bold text-white">
              云上影城
            </Link>

            <div className="hidden items-center gap-4 md:flex">
              {navItems.map((item) => {
                const active = isActiveLink(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`text-sm transition-colors ${
                      active ? 'font-semibold text-purple-200' : 'text-white hover:text-purple-200'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="hidden items-center gap-3 md:flex">
            {user && (
              <div className="relative">
                <button
                  onClick={() => setShowNotifications((prev) => !prev)}
                  className="relative p-2 text-white transition-colors hover:text-purple-200"
                  aria-label="消息通知"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                    />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg">
                    <div className="border-b border-gray-200 px-3 py-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-gray-900">消息通知</h3>
                        {unreadCount > 0 && <span className="text-xs text-gray-500">{unreadCount} 条未读</span>}
                      </div>
                    </div>
                    <div className="max-h-64 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-sm text-gray-500">暂无消息</div>
                      ) : (
                        notifications.map((notification) => (
                          <button
                            key={notification.id}
                            type="button"
                            className={`w-full border-b border-gray-100 px-3 py-3 text-left hover:bg-gray-50 ${
                              notification.isRead ? 'bg-white' : 'bg-purple-50/50'
                            }`}
                            onClick={() => handleNotificationClick(notification)}
                            onMouseEnter={() => {
                              void handleNotificationHover(notification);
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-gray-900">{notification.title}</p>
                                <p className="mt-1 text-sm text-gray-600">{notification.message}</p>
                                <p className="mt-1 text-xs text-gray-400">{new Date(notification.createdAt).toLocaleString()}</p>
                              </div>
                              {!notification.isRead && <span className="mt-1 h-2 w-2 rounded-full bg-purple-500" />}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                    {notifications.length > 0 && (
                      <div className="border-t border-gray-200 px-3 py-2">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            router.push('/notifications');
                          }}
                          className="text-sm text-purple-600 hover:text-purple-700"
                        >
                          查看全部通知
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {user ? (
              <div className="group relative">
                <button className="flex items-center gap-2 transition-colors hover:text-purple-200">
                  {renderAvatar('h-7 w-7')}
                  <span className="max-w-24 truncate text-sm text-white">{user.username}</span>
                  <svg className="h-4 w-4 text-purple-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                <div className="invisible absolute right-0 z-50 mt-2 w-48 rounded-md border border-gray-200 bg-white opacity-0 shadow-lg transition-all duration-150 group-hover:visible group-hover:opacity-100">
                  <div className="border-b border-gray-200 px-3 py-2">
                    <div className="flex items-center gap-2">
                      {renderAvatar('h-8 w-8')}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-900">{user.username}</p>
                        <p className="text-xs text-gray-500">{getRoleText(user.role)}</p>
                      </div>
                    </div>
                  </div>
                  <div className="py-1 text-sm">
                    <Link href="/profile" className="block px-3 py-2 text-gray-700 hover:bg-gray-50">
                      个人信息
                    </Link>
                    <Link href="/orders" className="block px-3 py-2 text-gray-700 hover:bg-gray-50">
                      我的订单
                    </Link>
                    {user.role === 'admin' && (
                      <Link href="/admin" className="block px-3 py-2 text-gray-700 hover:bg-gray-50">
                        管理后台
                      </Link>
                    )}
                    {user.role === 'cinema' && (
                      <Link href="/cinema" className="block px-3 py-2 text-gray-700 hover:bg-gray-50">
                        影院管理
                      </Link>
                    )}
                    <button
                      onClick={handleLogout}
                      className="block w-full px-3 py-2 text-left text-red-600 hover:bg-red-50"
                    >
                      退出登录
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link href="/login" className="text-sm text-white transition-colors hover:text-purple-200">
                  登录
                </Link>
                <Link
                  href="/register"
                  className="rounded border border-purple-200 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-[#4a3f6b]"
                >
                  注册
                </Link>
              </div>
            )}
          </div>

          <div className="md:hidden">
            <button
              onClick={() => setIsMenuOpen((prev) => !prev)}
              className="p-2 text-white transition-colors hover:text-purple-200"
              aria-label="切换菜单"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {isMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {isMenuOpen && (
          <div className="border-t border-purple-500 py-2 md:hidden">
            {navItems.map((item) => {
              const active = isActiveLink(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block rounded px-3 py-2 text-sm transition-colors ${
                    active ? 'bg-[#4a3f6b] text-white' : 'text-white hover:bg-[#4a3f6b]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {user ? (
              <>
                <div className="mt-2 border-t border-white/20 px-3 py-2">
                  <div className="flex items-center gap-2">
                    {renderAvatar('h-8 w-8')}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{user.username}</p>
                      <p className="text-xs text-purple-100">{getRoleText(user.role)}</p>
                    </div>
                  </div>
                </div>
                <Link
                  href="/notifications"
                  className="block rounded px-3 py-2 text-sm text-white transition-colors hover:bg-[#4a3f6b]"
                >
                  消息通知{unreadCount > 0 ? ` (${unreadCount})` : ''}
                </Link>
                <Link
                  href="/profile"
                  className="block rounded px-3 py-2 text-sm text-white transition-colors hover:bg-[#4a3f6b]"
                >
                  个人信息
                </Link>
                <Link
                  href="/orders"
                  className="block rounded px-3 py-2 text-sm text-white transition-colors hover:bg-[#4a3f6b]"
                >
                  我的订单
                </Link>
                {user.role === 'admin' && (
                  <Link
                    href="/admin"
                    className="block rounded px-3 py-2 text-sm text-white transition-colors hover:bg-[#4a3f6b]"
                  >
                    管理后台
                  </Link>
                )}
                {user.role === 'cinema' && (
                  <Link
                    href="/cinema"
                    className="block rounded px-3 py-2 text-sm text-white transition-colors hover:bg-[#4a3f6b]"
                  >
                    影院管理
                  </Link>
                )}
                <button
                  onClick={handleLogout}
                  className="block w-full rounded px-3 py-2 text-left text-sm text-red-100 transition-colors hover:bg-[#4a3f6b] hover:text-white"
                >
                  退出登录
                </button>
              </>
            ) : (
              <div className="mt-2 space-y-1">
                <Link
                  href="/login"
                  className="block rounded px-3 py-2 text-sm text-white transition-colors hover:bg-[#4a3f6b]"
                >
                  登录
                </Link>
                <Link
                  href="/register"
                  className="block rounded px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#4a3f6b]"
                >
                  注册
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
