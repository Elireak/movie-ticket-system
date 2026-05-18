'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Cinema, User } from '@/types';
import SmartImage from '@/components/SmartImage';

interface CinemaWithUser extends Cinema {
  user?: User;
}

export default function CinemasPage() {
  const [cinemas, setCinemas] = useState<CinemaWithUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCinemas = async () => {
      try {
        const response = await fetch('/api/cinemas?verified=true');
        if (!response.ok) {
          throw new Error(`请求失败：${response.status}`);
        }
        const data = await response.json();
        const list = Array.isArray(data?.cinemas) ? data.cinemas : [];
        setCinemas(list);
      } catch (error) {
        console.error('获取影院列表失败:', error);
        setCinemas([]);
      } finally {
        setLoading(false);
      }
    };

    void fetchCinemas();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">合作影院</h1>
        <p className="text-gray-600">以下影院均已通过认证，可直接查看场次并购票。</p>
      </div>

      {cinemas.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg shadow">
          <div className="text-gray-700 text-lg mb-2">暂无可展示影院</div>
          <p className="text-gray-500">更多影院正在接入中，请稍后再来查看。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {cinemas.map((cinema) => (
            <div
              key={cinema.id}
              className="bg-white rounded-lg shadow-lg overflow-hidden hover:shadow-xl transition-shadow"
            >
              <div className="relative h-48 bg-gradient-to-r from-red-500 to-red-700">
                <SmartImage
                  src={cinema.avatarUrl}
                  alt={cinema.name}
                  className="w-full h-full object-cover"
                  type="cinema"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent"></div>
                <div className="absolute bottom-4 left-4 text-white">
                  <h2 className="text-2xl font-bold line-clamp-1">{cinema.name}</h2>
                </div>
              </div>

              <div className="p-6 space-y-3">
                <div className="text-sm text-gray-700 line-clamp-2">地址：{cinema.address}</div>
                <div className="text-sm text-gray-700">电话：{cinema.phone}</div>
                <div className="text-sm text-gray-700">影厅数量：{cinema.totalScreens} 个</div>
                {cinema.description && (
                  <div className="pt-2 border-t border-gray-100 text-sm text-gray-600 line-clamp-2">
                    {cinema.description}
                  </div>
                )}

                <Link
                  href={`/cinemas/${cinema.id}`}
                  className="mt-4 w-full bg-red-600 text-white text-center py-2 px-4 rounded-lg hover:bg-red-700 transition font-medium block"
                >
                  查看详情
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-12 text-center">
        <div className="bg-gray-50 rounded-lg p-8">
          <h3 className="text-xl font-semibold text-gray-900 mb-4">影院入驻合作</h3>
          <p className="text-gray-600 mb-6">如果你是影院经营者，欢迎入驻平台提供在线售票服务。</p>
          <Link
            href="/register"
            className="inline-block bg-red-600 text-white px-6 py-3 rounded-lg hover:bg-red-700 transition font-medium"
          >
            申请合作
          </Link>
        </div>
      </div>
    </div>
  );
}
