'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import SmartImage from '@/components/SmartImage';
import { formatBoxOffice } from '@/lib/boxOffice';
import { Actor, Movie } from '@/types';

const sortMovies = (a: Movie, b: Movie) => {
  if (b.rating !== a.rating) {
    return b.rating - a.rating;
  }
  return Number(b.boxOffice || 0) - Number(a.boxOffice || 0);
};

export default function ActorDetailPage() {
  const params = useParams<{ id: string | string[] }>();
  const actorId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [actor, setActor] = useState<Actor | null>(null);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!actorId) {
        setActor(null);
        setMovies([]);
        setLoading(false);
        return;
      }

      try {
        const [actorRes, moviesRes] = await Promise.all([
          fetch(`/api/actors/${actorId}`),
          fetch('/api/movies'),
        ]);

        if (actorRes.ok) {
          const actorData = (await actorRes.json()) as Actor;
          setActor(actorData);
        } else {
          setActor(null);
        }

        if (moviesRes.ok) {
          const moviesData = (await moviesRes.json()) as Movie[];
          setMovies(Array.isArray(moviesData) ? moviesData : []);
        } else {
          setMovies([]);
        }
      } catch (error) {
        console.error('获取演员详情失败:', error);
        setActor(null);
        setMovies([]);
      } finally {
        setLoading(false);
      }
    };

    void fetchData();
  }, [actorId]);

  const allParticipatedMovies = useMemo(
    () =>
      movies
        .filter((movie) => (movie.actors || []).some((item) => item.id === actorId))
        .sort(sortMovies),
    [actorId, movies]
  );

  const nowPlayingMovies = useMemo(
    () => allParticipatedMovies.filter((movie) => movie.status === 'now_playing'),
    [allParticipatedMovies]
  );

  const comingSoonMovies = useMemo(
    () => allParticipatedMovies.filter((movie) => movie.status === 'coming_soon'),
    [allParticipatedMovies]
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    );
  }

  if (!actor) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">演员不存在</h1>
          <Link href="/movies" className="text-red-600 hover:text-red-500">
            返回电影列表
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="bg-white rounded-lg shadow-lg p-6 md:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="w-28 h-28 rounded-full overflow-hidden bg-gray-200 mx-auto sm:mx-0 flex-shrink-0">
            <SmartImage
              src={actor.avatarUrl}
              alt={actor.name}
              className="w-full h-full object-cover"
              type="actor"
            />
          </div>
          <div className="text-center sm:text-left">
            <h1 className="text-3xl font-bold text-gray-900">{actor.name}</h1>
            {actor.bio?.trim() && <p className="text-gray-600 mt-2 leading-relaxed">{actor.bio}</p>}
            <p className="text-gray-600 mt-2">
              正在热映 {nowPlayingMovies.length} 部，全部参演 {allParticipatedMovies.length} 部
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-lg p-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">正在热映</h2>
        {nowPlayingMovies.length === 0 ? (
          <p className="text-gray-500">该演员当前暂无热映电影。</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {nowPlayingMovies.map((movie) => (
              <Link
                key={movie.id}
                href={`/movies/${movie.id}`}
                className="bg-white border border-gray-200 rounded-lg overflow-hidden hover:shadow-md hover:border-red-300 transition"
              >
                <div className="aspect-[2/3] bg-gray-100">
                  <SmartImage
                    src={movie.posterUrl}
                    alt={movie.title}
                    className="w-full h-full object-cover"
                    type="poster"
                  />
                </div>
                <div className="p-4">
                  <h3 className="text-lg font-semibold text-gray-900 line-clamp-2">{movie.title}</h3>
                  <div className="text-sm text-gray-600 mt-2">{movie.genre}</div>
                  <div className="text-sm text-gray-600 mt-1">{movie.duration} 分钟</div>
                  <div className="flex items-center justify-between mt-3">
                    <span className="text-sm text-yellow-500 font-semibold">
                      ★ {movie.rating.toFixed(1)}
                    </span>
                    <span className="text-sm text-red-600 font-semibold">
                      {formatBoxOffice(movie.boxOffice, { zeroText: '暂无票房' })}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {comingSoonMovies.length > 0 && (
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">即将上映</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {comingSoonMovies.map((movie) => (
              <Link
                key={movie.id}
                href={`/movies/${movie.id}`}
                className="bg-white border border-gray-200 rounded-lg overflow-hidden hover:shadow-md hover:border-red-300 transition"
              >
                <div className="aspect-[2/3] bg-gray-100">
                  <SmartImage
                    src={movie.posterUrl}
                    alt={movie.title}
                    className="w-full h-full object-cover"
                    type="poster"
                  />
                </div>
                <div className="p-4">
                  <h3 className="text-lg font-semibold text-gray-900 line-clamp-2">{movie.title}</h3>
                  <div className="text-sm text-gray-600 mt-2">{movie.genre}</div>
                  <div className="text-sm text-gray-600 mt-1">上映日期：{movie.releaseDate}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
