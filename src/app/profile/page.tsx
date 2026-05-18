'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import FileUpload from '@/components/FileUpload';
import { User } from '@/types';

const quickRechargeOptions = [50, 100, 200, 500, 1000, 2000];

const getRoleText = (role: User['role']) => {
  if (role === 'admin') {
    return '管理员';
  }
  if (role === 'cinema') {
    return '影院';
  }
  return '游客';
};

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [avatarRefreshKey, setAvatarRefreshKey] = useState(0);

  const [showRechargeModal, setShowRechargeModal] = useState(false);
  const [rechargeAmount, setRechargeAmount] = useState('');

  const [showEditModal, setShowEditModal] = useState(false);
  const [editFormData, setEditFormData] = useState({ username: '', email: '', phone: '' });

  const { user: authUser, updateUser, refreshUserInfo, logout, loading: authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!authUser) {
      router.push('/login');
      return;
    }

    setUser(authUser);
    setEditFormData({
      username: authUser.username || '',
      email: authUser.email || '',
      phone: authUser.phone || '',
    });
    void refreshUserInfo();
  }, [authLoading, authUser, refreshUserInfo, router]);

  const avatarSrc = useMemo(() => {
    if (!user?.avatarUrl || user.avatarUrl === 'origin.jpg') {
      return '/api/static/origin.jpg';
    }
    const stamp = new Date(user.updatedAt).getTime() || Date.now();
    return `/api/uploads${user.avatarUrl}?t=${stamp}-${avatarRefreshKey}`;
  }, [avatarRefreshKey, user?.avatarUrl, user?.updatedAt]);

  const handleRecharge = async () => {
    if (!user) {
      return;
    }

    const amount = Number(rechargeAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      alert('请输入有效金额');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/user/balance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount,
        }),
      });

      if (!response.ok) {
        throw new Error('充值失败');
      }

      const data = await response.json();
      setUser((prev) => (prev ? { ...prev, balance: data.newBalance } : prev));
      updateUser({ balance: data.newBalance });
      setShowRechargeModal(false);
      setRechargeAmount('');
      alert('充值成功');
    } catch (error) {
      console.error('充值失败:', error);
      alert('充值失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateProfile = async () => {
    if (!user) {
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/user/balance', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: editFormData.username,
          email: editFormData.email,
          phone: editFormData.phone,
        }),
      });

      if (!response.ok) {
        const errorPayload = (await response.json().catch(() => ({} as { error?: string }))) as {
          error?: string;
        };
        throw new Error(errorPayload.error || '更新失败');
      }

      const data = (await response.json()) as User;
      setUser(data);
      updateUser({
        username: data.username,
        email: data.email,
        phone: data.phone,
        updatedAt: data.updatedAt,
      });
      setShowEditModal(false);
      alert('资料已更新');
    } catch (error) {
      console.error('更新个人资料失败:', error);
      alert(error instanceof Error ? error.message : '更新失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const handleAvatarUpload = async (file: File) => {
    if (!user) {
      return;
    }

    const formData = new FormData();
    formData.append('avatar', file);

    try {
      const response = await fetch('/api/user/avatar', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || '头像上传失败');
      }

      const data = await response.json();
      const now = new Date();
      const updatedUser: User = {
        ...user,
        avatarUrl: data.avatarUrl,
        updatedAt: now,
      };

      setUser(updatedUser);
      updateUser({ avatarUrl: data.avatarUrl, updatedAt: now });
      setAvatarRefreshKey((prev) => prev + 1);
    } catch (error) {
      console.error('头像上传失败:', error);
      alert(error instanceof Error ? error.message : '头像上传失败');
    }
  };

  const handleDeactivateAccount = async () => {
    if (!user) {
      return;
    }

    const confirmed = window.confirm(
      '确定要注销当前账户吗？注销后该账号、邮箱和手机号可以重新注册，但历史订单和评论会保留为已注销用户记录。'
    );
    if (!confirmed) {
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/user/account', {
        method: 'DELETE',
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({} as { error?: string }))) as {
          error?: string;
        };
        throw new Error(payload.error || '注销失败');
      }

      logout();
      router.push('/register');
    } catch (error) {
      console.error('注销账户失败:', error);
      alert(error instanceof Error ? error.message : '注销失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-[#392f59]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl rounded-lg bg-white p-8 shadow-lg">
        <div className="flex flex-col gap-8 md:flex-row">
          <div className="flex-shrink-0">
            <div className="relative">
              <img
                key={`avatar-${avatarRefreshKey}`}
                src={avatarSrc}
                alt={user.username}
                className="h-32 w-32 rounded-full border-4 border-gray-200 object-cover"
                onError={(event) => {
                  event.currentTarget.src = '/api/static/origin.jpg';
                }}
              />
              <div className="absolute bottom-0 right-0">
                <FileUpload
                  accept="image/*"
                  onFileSelect={(file) => {
                    void handleAvatarUpload(file);
                  }}
                  className="cursor-pointer rounded-full bg-[#392f59] p-2 shadow-lg transition-colors hover:bg-[#4a3f6b]"
                  showText={false}
                >
                  <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                    />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </FileUpload>
              </div>
            </div>
          </div>

          <div className="flex-grow space-y-4">
            <div className="flex items-center">
              <span className="w-24 text-lg font-semibold text-gray-600">账号：</span>
              <span className="text-lg font-medium text-black">{user.account || user.username}</span>
            </div>

            <div className="flex items-center">
              <span className="w-24 text-lg font-semibold text-gray-600">用户名：</span>
              <span className="text-lg font-medium text-black">{user.username}</span>
            </div>

            <div className="flex items-center">
              <span className="w-24 text-lg font-semibold text-gray-600">邮箱：</span>
              <span className="break-all text-lg font-medium text-black">{user.email}</span>
            </div>

            <div className="flex items-center">
              <span className="w-24 text-lg font-semibold text-gray-600">电话：</span>
              <span className="text-lg font-medium text-black">{user.phone || '未设置'}</span>
            </div>

            <div className="flex items-center">
              <span className="w-24 text-lg font-semibold text-gray-600">余额：</span>
              <span className="text-lg font-bold text-[#392f59]">¥{(user.balance || 0).toFixed(2)}</span>
            </div>

            <div className="flex items-center">
              <span className="w-24 text-lg font-semibold text-gray-600">用户类型：</span>
              <span className="text-lg font-medium text-black">{getRoleText(user.role)}</span>
            </div>

            <div className="flex items-center">
              <span className="w-24 text-lg font-semibold text-gray-600">注册时间：</span>
              <span className="text-lg font-medium text-black">
                {new Date(user.createdAt).toLocaleDateString('zh-CN')}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-8 border-t border-gray-200 pt-6">
          <div className="flex flex-col justify-center gap-4 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                setEditFormData({
                  username: user.username || '',
                  email: user.email || '',
                  phone: user.phone || '',
                });
                setShowEditModal(true);
              }}
              className="rounded-lg bg-[#392f59] px-8 py-3 font-semibold text-white transition-colors hover:bg-[#4a3f6b]"
            >
              编辑资料
            </button>
            <button
              type="button"
              onClick={() => router.push('/orders')}
              className="rounded-lg bg-green-600 px-8 py-3 font-semibold text-white transition-colors hover:bg-green-700"
            >
              我的订单
            </button>
            <button
              type="button"
              onClick={() => router.push('/my-reviews')}
              className="rounded-lg bg-blue-600 px-8 py-3 font-semibold text-white transition-colors hover:bg-blue-700"
            >
              我的评论
            </button>
            <button
              type="button"
              onClick={() => setShowRechargeModal(true)}
              className="rounded-lg bg-purple-600 px-8 py-3 font-semibold text-white transition-colors hover:bg-purple-700"
            >
              账户充值
            </button>
            <button
              type="button"
              onClick={() => void handleDeactivateAccount()}
              disabled={loading}
              className="rounded-lg bg-red-600 px-8 py-3 font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
            >
              注销账户
            </button>
          </div>
        </div>
      </div>

      {showRechargeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-md rounded-lg bg-white p-8">
            <h3 className="mb-6 text-xl font-bold text-black">账户充值</h3>

            <div className="mb-6">
              <label className="mb-2 block text-base font-medium text-black">充值金额</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 transform font-medium text-black">
                  ¥
                </span>
                <input
                  type="number"
                  value={rechargeAmount}
                  onChange={(event) => setRechargeAmount(event.target.value)}
                  placeholder="请输入充值金额"
                  className="w-full rounded-lg border border-gray-300 py-2 pl-8 pr-3 text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#392f59]"
                  min="1"
                  step="0.01"
                />
              </div>
            </div>

            <div className="mb-6 grid grid-cols-3 gap-2">
              {quickRechargeOptions.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setRechargeAmount(amount.toString())}
                  className="rounded-lg bg-gray-100 px-3 py-2 text-base font-medium text-black transition hover:bg-gray-200"
                >
                  ¥{amount}
                </button>
              ))}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowRechargeModal(false);
                  setRechargeAmount('');
                }}
                className="flex-1 rounded-lg bg-gray-200 py-2 font-medium text-black transition hover:bg-gray-300"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void handleRecharge()}
                disabled={loading}
                className="flex-1 rounded-lg bg-[#392f59] py-2 font-medium text-white transition hover:bg-[#4a3f6b] disabled:opacity-50"
              >
                {loading ? '充值中...' : '确认充值'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-md rounded-lg bg-white p-8">
            <h3 className="mb-6 text-xl font-bold text-black">编辑个人资料</h3>

            <div className="mb-6 space-y-4">
              <div>
                <label className="mb-2 block text-base font-medium text-black">用户名（昵称）</label>
                <input
                  type="text"
                  value={editFormData.username}
                  onChange={(event) =>
                    setEditFormData((prev) => ({
                      ...prev,
                      username: event.target.value,
                    }))
                  }
                  placeholder="请输入用户名"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#392f59]"
                />
              </div>
              <div>
                <label className="mb-2 block text-base font-medium text-black">邮箱</label>
                <input
                  type="email"
                  value={editFormData.email}
                  onChange={(event) =>
                    setEditFormData((prev) => ({
                      ...prev,
                      email: event.target.value,
                    }))
                  }
                  placeholder="请输入邮箱"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#392f59]"
                />
              </div>
              <div>
                <label className="mb-2 block text-base font-medium text-black">电话</label>
                <input
                  type="tel"
                  value={editFormData.phone}
                  onChange={(event) =>
                    setEditFormData((prev) => ({
                      ...prev,
                      phone: event.target.value,
                    }))
                  }
                  placeholder="请输入手机号"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#392f59]"
                />
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="flex-1 rounded-lg bg-gray-200 py-2 font-medium text-black transition hover:bg-gray-300"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void handleUpdateProfile()}
                disabled={loading}
                className="flex-1 rounded-lg bg-[#392f59] py-2 font-medium text-white transition hover:bg-[#4a3f6b] disabled:opacity-50"
              >
                {loading ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
