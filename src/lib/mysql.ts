import mysql, { Pool } from 'mysql2/promise';

let pool: Pool | null = null;

function getEnv(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`缺少数据库配置: ${name}`);
  }
  return value;
}

export function getMySQLPool(): Pool {
  if (pool) {
    return pool;
  }

  const host = process.env.MYSQL_HOST ?? process.env.DB_HOST ?? '127.0.0.1';
  const port = Number(process.env.MYSQL_PORT ?? process.env.DB_PORT ?? 3306);
  const user = process.env.MYSQL_USER ?? process.env.DB_USER ?? 'root';
  const password = process.env.MYSQL_PASSWORD ?? process.env.DB_PASSWORD ?? '';
  const database = getEnv('MYSQL_DATABASE', process.env.DB_NAME ?? 'movie_ticket_system');

  pool = mysql.createPool({
    host,
    port,
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  return pool;
}
