import {
  Actor,
  Movie,
  Cinema,
  User,
  Order,
  Screening,
  Seat,
  Notification,
  Review,
  ReviewReply,
  MovieWatchStatus,
  RecommendationFeedback,
} from '@/types';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getMySQLPool } from './mysql';

type DataBundle = {
  actors: Actor[];
  movies: Movie[];
  cinemas: Cinema[];
  users: User[];
  orders: Order[];
  screenings: Screening[];
  seats: Seat[];
  notifications: Notification[];
  reviews: Review[];
  reviewReplies: ReviewReply[];
  movieWatchStatuses: MovieWatchStatus[];
  recommendationFeedbacks: RecommendationFeedback[];
};

const TABLES = {
  actors: 'actors',
  movies: 'movies',
  cinemas: 'cinemas',
  users: 'users',
  orders: 'orders',
  screenings: 'screenings',
  seats: 'seats',
  notifications: 'notifications',
  reviews: 'reviews',
  reviewReplies: 'review_replies',
  movieWatchStatuses: 'movie_watch_statuses',
  recommendationFeedbacks: 'recommendation_feedbacks',
} as const;

type TableName = (typeof TABLES)[keyof typeof TABLES];

async function ensureTables(connection?: PoolConnection): Promise<void> {
  const executor = connection ?? getMySQLPool();
  const tableNames = Object.values(TABLES);

  for (const tableName of tableNames) {
    await executor.query(
      `CREATE TABLE IF NOT EXISTS \`${tableName}\` (
        id VARCHAR(191) PRIMARY KEY,
        data JSON NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    );
  }
}

function parseJsonColumn<T>(value: unknown): T {
  if (typeof value === 'string') {
    return JSON.parse(value) as T;
  }
  if (Buffer.isBuffer(value)) {
    return JSON.parse(value.toString('utf8')) as T;
  }
  return value as T;
}

async function loadTableData<T>(tableName: TableName): Promise<T[]> {
  const pool = getMySQLPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT data FROM \`${tableName}\``
  );
  return rows.map((row) => parseJsonColumn<T>(row.data));
}

async function replaceTableData<T extends { id: string }>(
  connection: PoolConnection,
  tableName: TableName,
  records: T[]
): Promise<void> {
  await connection.query(`DELETE FROM \`${tableName}\``);
  if (records.length === 0) {
    return;
  }

  const placeholders = records.map(() => '(?, CAST(? AS JSON))').join(', ');
  const values: unknown[] = [];
  for (const record of records) {
    values.push(String(record.id), JSON.stringify(record));
  }

  await connection.query(
    `INSERT INTO \`${tableName}\` (id, data) VALUES ${placeholders}`,
    values
  );
}

export async function saveAllData(data: DataBundle): Promise<void> {
  const pool = getMySQLPool();
  const connection = await pool.getConnection();

  try {
    await ensureTables(connection);
    await connection.beginTransaction();

    await replaceTableData(connection, TABLES.actors, data.actors);
    await replaceTableData(connection, TABLES.movies, data.movies);
    await replaceTableData(connection, TABLES.cinemas, data.cinemas);
    await replaceTableData(connection, TABLES.users, data.users);
    await replaceTableData(connection, TABLES.orders, data.orders);
    await replaceTableData(connection, TABLES.screenings, data.screenings);
    await replaceTableData(connection, TABLES.seats, data.seats);
    await replaceTableData(connection, TABLES.notifications, data.notifications);
    await replaceTableData(connection, TABLES.reviews, data.reviews);
    await replaceTableData(connection, TABLES.reviewReplies, data.reviewReplies);
    await replaceTableData(connection, TABLES.movieWatchStatuses, data.movieWatchStatuses);
    await replaceTableData(connection, TABLES.recommendationFeedbacks, data.recommendationFeedbacks);

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function loadAllData(): Promise<DataBundle> {
  await ensureTables();

  return {
    actors: await loadTableData<Actor>(TABLES.actors),
    movies: await loadTableData<Movie>(TABLES.movies),
    cinemas: await loadTableData<Cinema>(TABLES.cinemas),
    users: await loadTableData<User>(TABLES.users),
    orders: await loadTableData<Order>(TABLES.orders),
    screenings: await loadTableData<Screening>(TABLES.screenings),
    seats: await loadTableData<Seat>(TABLES.seats),
    notifications: await loadTableData<Notification>(TABLES.notifications),
    reviews: await loadTableData<Review>(TABLES.reviews),
    reviewReplies: await loadTableData<ReviewReply>(TABLES.reviewReplies),
    movieWatchStatuses: await loadTableData<MovieWatchStatus>(TABLES.movieWatchStatuses),
    recommendationFeedbacks: await loadTableData<RecommendationFeedback>(TABLES.recommendationFeedbacks),
  };
}

export async function hasPersistedData(): Promise<boolean> {
  await ensureTables();
  const pool = getMySQLPool();

  const [movieRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM \`${TABLES.movies}\``
  );
  const [cinemaRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM \`${TABLES.cinemas}\``
  );

  const moviesCount = Number(movieRows[0]?.total ?? 0);
  const cinemasCount = Number(cinemaRows[0]?.total ?? 0);
  return moviesCount > 0 && cinemasCount > 0;
}
