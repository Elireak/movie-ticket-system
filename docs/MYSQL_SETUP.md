# MySQL Setup

## 1. Create database

```sql
CREATE DATABASE movie_ticket_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## 2. Configure env

Set these in `.env.local`:

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=123456
MYSQL_DATABASE=movie_ticket_system
```

## 3. Start app

```bash
npm run dev
```

The app auto-creates tables on first request and seeds default data when the database is empty.
