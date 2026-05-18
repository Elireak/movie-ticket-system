'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

const demoAccounts = [
  { label: '管理员', account: 'admin', password: 'admin123' },
  { label: '游客', account: 'customer1', password: '123456' },
  { label: '影院', account: 'cinema1', password: '123456' },
];

function LoginPageContent() {
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const success = await login(account, password);
      if (!success) {
        setError('账号/邮箱或密码错误');
        return;
      }

      const userData = JSON.parse(localStorage.getItem('user') || '{}') as {
        role?: 'admin' | 'cinema' | 'customer';
      };
      const redirectUrl = searchParams.get('redirect') || '/';

      if (userData.role === 'admin') {
        router.push('/admin');
      } else if (userData.role === 'cinema') {
        router.push('/cinema');
      } else {
        router.push(redirectUrl);
      }
    } catch {
      setError('登录失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8">
        <div>
          <h1 className="mt-6 text-center text-3xl font-extrabold text-gray-900">登录您的账号</h1>
          <p className="mt-2 text-center text-sm text-black">
            还没有账号？
            <Link href="/register" className="ml-1 font-medium text-[#392f59] hover:text-[#4a3f6b]">
              立即注册
            </Link>
          </p>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-red-600">
              {error}
            </div>
          )}

          <div className="-space-y-px rounded-md shadow-sm">
            <div>
              <input
                id="account"
                name="account"
                type="text"
                required
                value={account}
                onChange={(event) => setAccount(event.target.value)}
                className="relative block w-full rounded-none rounded-t-md border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-500 focus:z-10 focus:border-[#392f59] focus:outline-none focus:ring-[#392f59]"
                placeholder="账号或邮箱"
              />
            </div>
            <div>
              <input
                id="password"
                name="password"
                type="password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="relative block w-full rounded-none rounded-b-md border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-500 focus:z-10 focus:border-[#392f59] focus:outline-none focus:ring-[#392f59]"
                placeholder="密码"
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative flex w-full justify-center rounded-md border border-transparent bg-[#392f59] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#4a3f6b] focus:outline-none focus:ring-2 focus:ring-[#392f59] focus:ring-offset-2 disabled:opacity-50"
            >
              {loading ? '登录中...' : '登录'}
            </button>
          </div>

          <div className="text-center text-sm text-gray-500">
            <p>测试账号：</p>
            {demoAccounts.map((item) => (
              <p key={item.label}>
                {item.label}：{item.account} / {item.password}
              </p>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gray-50">
          <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-[#392f59]" />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
