import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { Movie, Order, Review, RecommendationFeedback } from '@/types';

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 20;

const POSITIVE_ORDER_STATUSES = new Set<Order['status']>([
  'paid',
  'ticket_collected',
  'completed',
]);

type RecommendationResult = {
  movie: Movie;
  score: number;
  reasons: string[];
};

const parseLimit = (rawValue: string | null): number => {
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_LIMIT;
  }

  return Math.min(MAX_LIMIT, Math.floor(parsed));
};

const splitGenres = (genreValue: string): string[] =>
  genreValue
    .split(/[\/,\u3001\uFF0C\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);

const addWeight = (target: Map<string, number>, key: string, value: number): void => {
  if (!key || !Number.isFinite(value) || value === 0) {
    return;
  }
  target.set(key, (target.get(key) || 0) + value);
};

const addReason = (target: Map<string, number>, reason: string, score: number): void => {
  if (!reason || !Number.isFinite(score) || score <= 0) {
    return;
  }
  target.set(reason, (target.get(reason) || 0) + score);
};

const getMovieIdFromOrder = (
  order: Order,
  screeningMovieMap: Map<string, string>
): string | null => screeningMovieMap.get(order.screeningId) || null;

const getPopularityScore = (movie: Movie, maxBoxOffice: number): number => {
  const ratingScore = Number.isFinite(movie.rating) ? movie.rating / 2 : 0;
  const boxOffice = Math.max(0, Number(movie.boxOffice || 0));
  const boxOfficeScore =
    maxBoxOffice > 0
      ? (Math.log10(boxOffice + 1) / Math.log10(maxBoxOffice + 1)) * 2
      : 0;
  const statusBoost = movie.status === 'now_playing' ? 0.8 : 0.2;

  return ratingScore + boxOfficeScore + statusBoost;
};

const buildUserRatingStatsMap = (
  reviews: Review[]
): Map<string, { sum: number; count: number }> => {
  const stats = new Map<string, { sum: number; count: number }>();

  for (const review of reviews) {
    if (typeof review.rating !== 'number' || !Number.isFinite(review.rating)) {
      continue;
    }

    const current = stats.get(review.movieId) || { sum: 0, count: 0 };
    current.sum += Number(review.rating);
    current.count += 1;
    stats.set(review.movieId, current);
  }

  return stats;
};

const attachSplitRatings = (
  movie: Movie,
  statsMap: Map<string, { sum: number; count: number }>
): Movie => {
  const stats = statsMap.get(movie.id);
  const userRatingCount = stats?.count || 0;
  const userRating =
    userRatingCount > 0 ? Math.round(((stats?.sum || 0) / userRatingCount) * 10) / 10 : null;

  return {
    ...movie,
    webRating: movie.rating,
    userRating,
    userRatingCount,
  };
};

const buildPopularRecommendations = (
  movies: Movie[],
  limit: number,
  excludedMovieIds: Set<string> = new Set()
): RecommendationResult[] => {
  const maxBoxOffice = Math.max(
    1,
    ...movies.map((movie) => Math.max(0, Number(movie.boxOffice || 0)))
  );

  return movies
    .filter((movie) => !excludedMovieIds.has(movie.id))
    .map((movie) => {
      const popularityScore = getPopularityScore(movie, maxBoxOffice);
      const reasons: string[] = [];

      if (movie.status === 'now_playing') {
        reasons.push('\u6b63\u5728\u70ed\u6620');
      }
      if (movie.rating >= 8.5) {
        reasons.push('\u53e3\u7891\u8f83\u9ad8');
      }
      if (reasons.length === 0) {
        reasons.push('\u7efc\u5408\u70ed\u5ea6\u63a8\u8350');
      }

      return {
        movie,
        score: popularityScore,
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
};

const applyFeedbackToSignals = (
  userFeedbacks: RecommendationFeedback[],
  addMovieSignal: (movieId: string, signal: number) => void,
  seenMovieIds: Set<string>,
  blockedMovieIds: Set<string>
): void => {
  for (const feedback of userFeedbacks) {
    if (feedback.type === 'not_interested') {
      seenMovieIds.add(feedback.movieId);
      blockedMovieIds.add(feedback.movieId);
      addMovieSignal(feedback.movieId, -6);
      continue;
    }

    if (feedback.type === 'less_like_this') {
      addMovieSignal(feedback.movieId, -4);
    }
  }
};

export async function GET(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    const { searchParams } = new URL(request.url);
    const limit = parseLimit(searchParams.get('limit'));

    const [movies, screenings, orders, reviews] = await Promise.all([
      api.getMovies(),
      api.getScreenings(),
      api.getOrders(),
      api.getReviews(),
    ]);
    const movieUserRatingStats = buildUserRatingStatsMap(reviews);

    const screeningMovieMap = new Map<string, string>(
      screenings.map((screening) => [screening.id, screening.movieId])
    );

    if (!currentUser) {
      const recommendations = buildPopularRecommendations(movies, limit);
      return NextResponse.json({
        recommendations: recommendations.map((item) => ({
          ...attachSplitRatings(item.movie, movieUserRatingStats),
          recommendationScore: Number(item.score.toFixed(2)),
          recommendationReasons: item.reasons,
        })),
        meta: {
          personalized: false,
          source: 'popular',
          summary: '\u767b\u5f55\u540e\u53ef\u57fa\u4e8e\u4f60\u7684\u884c\u4e3a\u751f\u6210\u4e2a\u6027\u5316\u63a8\u8350',
        },
      });
    }

    const userId = currentUser.id;
    const userFeedbacks = await api.getRecommendationFeedbacks(userId);

    const userOrders = orders.filter((order) => order.userId === userId);
    const userReviews = reviews.filter((review) => review.userId === userId);
    const likedReviews = reviews.filter(
      (review) => review.userId !== userId && review.likedUserIds.includes(userId)
    );

    const hasBehavior =
      userOrders.length > 0 ||
      userReviews.length > 0 ||
      likedReviews.length > 0 ||
      userFeedbacks.length > 0;
    if (!hasBehavior) {
      const recommendations = buildPopularRecommendations(movies, limit);
      return NextResponse.json({
        recommendations: recommendations.map((item) => ({
          ...attachSplitRatings(item.movie, movieUserRatingStats),
          recommendationScore: Number(item.score.toFixed(2)),
          recommendationReasons: item.reasons,
        })),
        meta: {
          personalized: false,
          source: 'popular',
          summary: `${currentUser.username} \u6682\u65e0\u884c\u4e3a\u6570\u636e\uff0c\u5148\u4e3a\u4f60\u5c55\u793a\u70ed\u95e8\u63a8\u8350`,
        },
      });
    }

    const movieMap = new Map<string, Movie>(movies.map((movie) => [movie.id, movie]));
    const seenMovieIds = new Set<string>();
    const blockedMovieIds = new Set<string>();
    const movieSignalMap = new Map<string, number>();

    const addMovieSignal = (movieId: string, signal: number): void => {
      if (!movieMap.has(movieId) || !Number.isFinite(signal) || signal === 0) {
        return;
      }
      movieSignalMap.set(movieId, (movieSignalMap.get(movieId) || 0) + signal);
    };

    for (const order of userOrders) {
      const movieId = getMovieIdFromOrder(order, screeningMovieMap);
      if (!movieId) {
        continue;
      }

      if (order.status !== 'cancelled') {
        seenMovieIds.add(movieId);
      }
      if (POSITIVE_ORDER_STATUSES.has(order.status)) {
        addMovieSignal(movieId, 3);
      }
    }

    for (const review of userReviews) {
      seenMovieIds.add(review.movieId);

      if (typeof review.rating === 'number') {
        if (review.rating >= 4.5) {
          addMovieSignal(review.movieId, 4);
        } else if (review.rating >= 4) {
          addMovieSignal(review.movieId, 3);
        } else if (review.rating >= 3) {
          addMovieSignal(review.movieId, 1);
        } else {
          addMovieSignal(review.movieId, -3);
        }
      } else {
        addMovieSignal(review.movieId, 0.8);
      }
    }

    for (const review of likedReviews) {
      addMovieSignal(review.movieId, 1.4);
    }

    applyFeedbackToSignals(userFeedbacks, addMovieSignal, seenMovieIds, blockedMovieIds);

    const positiveGenreWeights = new Map<string, number>();
    const negativeGenreWeights = new Map<string, number>();
    const positiveDirectorWeights = new Map<string, number>();
    const negativeDirectorWeights = new Map<string, number>();
    const positiveActorWeights = new Map<string, number>();
    const negativeActorWeights = new Map<string, number>();

    for (const [movieId, rawSignal] of movieSignalMap.entries()) {
      const movie = movieMap.get(movieId);
      if (!movie) {
        continue;
      }

      const genres = splitGenres(movie.genre);
      const safeSignal = Math.max(-6, Math.min(6, rawSignal));
      const isPositive = safeSignal >= 0;
      const signal = Math.abs(safeSignal);

      const genreTarget = isPositive ? positiveGenreWeights : negativeGenreWeights;
      const directorTarget = isPositive ? positiveDirectorWeights : negativeDirectorWeights;
      const actorTarget = isPositive ? positiveActorWeights : negativeActorWeights;

      const genreWeight = genres.length > 0 ? signal / genres.length : signal;
      for (const genre of genres) {
        addWeight(genreTarget, genre, genreWeight);
      }

      addWeight(directorTarget, movie.director, signal * 0.9);

      const actors = movie.actors || [];
      const actorWeight = actors.length > 0 ? (signal * 0.6) / actors.length : 0;
      for (const actor of actors) {
        addWeight(actorTarget, actor.name, actorWeight);
      }
    }

    const positiveSeedMovieIds = Array.from(movieSignalMap.entries())
      .filter(([, signal]) => signal > 0)
      .map(([movieId]) => movieId);

    const positiveReviewsByMovie = new Map<string, Review[]>();
    for (const review of reviews) {
      if (typeof review.rating === 'number' && review.rating >= 4) {
        const existing = positiveReviewsByMovie.get(review.movieId) || [];
        existing.push(review);
        positiveReviewsByMovie.set(review.movieId, existing);
      }
    }

    const positiveOrdersByMovie = new Map<string, Order[]>();
    for (const order of orders) {
      if (!POSITIVE_ORDER_STATUSES.has(order.status)) {
        continue;
      }
      const movieId = getMovieIdFromOrder(order, screeningMovieMap);
      if (!movieId) {
        continue;
      }
      const existing = positiveOrdersByMovie.get(movieId) || [];
      existing.push(order);
      positiveOrdersByMovie.set(movieId, existing);
    }

    const similarUserWeights = new Map<string, number>();
    for (const movieId of positiveSeedMovieIds) {
      const positiveReviewsOnMovie = positiveReviewsByMovie.get(movieId) || [];
      for (const review of positiveReviewsOnMovie) {
        if (review.userId === userId) {
          continue;
        }
        addWeight(
          similarUserWeights,
          review.userId,
          1.2 + (Number(review.rating) - 4) * 0.3
        );
      }

      const positiveOrdersOnMovie = positiveOrdersByMovie.get(movieId) || [];
      for (const order of positiveOrdersOnMovie) {
        if (order.userId === userId) {
          continue;
        }
        addWeight(similarUserWeights, order.userId, 0.7);
      }
    }

    let candidateMovies = movies.filter(
      (movie) => !seenMovieIds.has(movie.id) && !blockedMovieIds.has(movie.id)
    );
    if (candidateMovies.length === 0) {
      candidateMovies = movies.filter((movie) => !blockedMovieIds.has(movie.id));
    }
    if (candidateMovies.length === 0) {
      candidateMovies = movies;
    }

    const maxBoxOffice = Math.max(
      1,
      ...movies.map((movie) => Math.max(0, Number(movie.boxOffice || 0)))
    );

    const scoredRecommendations: RecommendationResult[] = candidateMovies.map((movie) => {
      const reasonScores = new Map<string, number>();

      const genres = splitGenres(movie.genre);
      let contentScore = 0;
      let topGenreMatch: { name: string; score: number } | null = null;

      for (const genre of genres) {
        const positive = positiveGenreWeights.get(genre) || 0;
        const negative = negativeGenreWeights.get(genre) || 0;
        const contribution = positive * 2.2 - negative * 2.4;
        contentScore += contribution;

        if (positive > 0 && (!topGenreMatch || positive > topGenreMatch.score)) {
          topGenreMatch = { name: genre, score: positive };
        }
      }

      if (topGenreMatch) {
        addReason(
          reasonScores,
          `\u504f\u597d${topGenreMatch.name}\u7c7b\u578b`,
          topGenreMatch.score * 2.2
        );
      }

      const directorPositive = positiveDirectorWeights.get(movie.director) || 0;
      const directorNegative = negativeDirectorWeights.get(movie.director) || 0;
      const directorContribution = directorPositive * 1.8 - directorNegative * 2;
      contentScore += directorContribution;
      if (directorPositive > 0) {
        addReason(
          reasonScores,
          `\u504f\u597d\u5bfc\u6f14 ${movie.director}`,
          directorPositive * 1.8
        );
      }

      let topActorMatch: { name: string; score: number } | null = null;
      for (const actor of movie.actors || []) {
        const positive = positiveActorWeights.get(actor.name) || 0;
        const negative = negativeActorWeights.get(actor.name) || 0;
        const contribution = positive * 1.3 - negative * 1.5;
        contentScore += contribution;

        if (positive > 0 && (!topActorMatch || positive > topActorMatch.score)) {
          topActorMatch = { name: actor.name, score: positive };
        }
      }
      if (topActorMatch) {
        addReason(
          reasonScores,
          `\u504f\u597d\u6f14\u5458 ${topActorMatch.name}`,
          topActorMatch.score * 1.3
        );
      }

      let collaborativeScore = 0;
      const moviePositiveReviews = positiveReviewsByMovie.get(movie.id) || [];
      for (const review of moviePositiveReviews) {
        const similarity = similarUserWeights.get(review.userId) || 0;
        if (similarity > 0) {
          collaborativeScore += similarity * 0.9;
        }
      }

      const moviePositiveOrders = positiveOrdersByMovie.get(movie.id) || [];
      for (const order of moviePositiveOrders) {
        const similarity = similarUserWeights.get(order.userId) || 0;
        if (similarity > 0) {
          collaborativeScore += similarity * 0.4;
        }
      }
      collaborativeScore = Math.min(collaborativeScore, 24);
      if (collaborativeScore > 0.6) {
        addReason(
          reasonScores,
          '\u76f8\u4f3c\u5f71\u8ff7\u4e5f\u559c\u6b22',
          collaborativeScore
        );
      }

      const popularityScore = getPopularityScore(movie, maxBoxOffice);
      if (movie.rating >= 8.5) {
        addReason(reasonScores, '\u53e3\u7891\u8f83\u9ad8', 1);
      }
      if (movie.status === 'now_playing') {
        addReason(reasonScores, '\u6b63\u5728\u70ed\u6620', 0.6);
      }

      const finalScore = contentScore * 1.35 + collaborativeScore * 1.25 + popularityScore;

      const reasons = Array.from(reasonScores.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([text]) => text)
        .slice(0, 3);

      if (reasons.length === 0) {
        reasons.push('\u7efc\u5408\u5174\u8da3\u5339\u914d');
      }

      return {
        movie,
        score: finalScore,
        reasons,
      };
    });

    const filteredRecommendations = scoredRecommendations
      .filter((item) => Number.isFinite(item.score))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    if (filteredRecommendations.length === 0) {
      const fallbackExcludedMovieIds = new Set<string>([...seenMovieIds, ...blockedMovieIds]);
      const popularFallback = buildPopularRecommendations(
        movies,
        limit,
        fallbackExcludedMovieIds
      );
      return NextResponse.json({
        recommendations: popularFallback.map((item) => ({
          ...attachSplitRatings(item.movie, movieUserRatingStats),
          recommendationScore: Number(item.score.toFixed(2)),
          recommendationReasons: item.reasons,
        })),
        meta: {
          personalized: false,
          source: 'popular',
          summary: '\u672a\u627e\u5230\u8db3\u591f\u5339\u914d\u9879\uff0c\u5df2\u8fd4\u56de\u70ed\u95e8\u63a8\u8350',
        },
      });
    }

    return NextResponse.json({
      recommendations: filteredRecommendations.map((item) => ({
        ...attachSplitRatings(item.movie, movieUserRatingStats),
        recommendationScore: Number(item.score.toFixed(2)),
        recommendationReasons: item.reasons,
      })),
      meta: {
        personalized: true,
        source: 'hybrid',
        behavior: {
          orders: userOrders.length,
          reviews: userReviews.length,
          likes: likedReviews.length,
          feedbacks: userFeedbacks.length,
          seedMovies: positiveSeedMovieIds.length,
        },
        summary: '\u5df2\u6839\u636e\u4f60\u7684\u8d2d\u7968\u3001\u8bc4\u5206\u3001\u70b9\u8d5e\u548c\u53cd\u9988\u884c\u4e3a\u751f\u6210\u4e2a\u6027\u5316\u63a8\u8350',
      },
    });
  } catch (error) {
    console.error('\u83b7\u53d6\u63a8\u8350\u5217\u8868\u5931\u8d25:', error);
    return NextResponse.json(
      {
        error: '\u83b7\u53d6\u63a8\u8350\u5217\u8868\u5931\u8d25',
        recommendations: [],
      },
      { status: 500 }
    );
  }
}
