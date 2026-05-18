# 电影票务系统 - 快速开始

一个基于 Next.js 的在线电影票务管理系统，当前版本使用 **MySQL** 存储业务数据。

## 快速开始（4 步上手）

### 1️⃣ 安装依赖
```bash
npm install
```

### 2️⃣ 创建数据库
```sql
CREATE DATABASE movie_ticket_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 3️⃣ 配置环境变量
复制 `.env.example` 为 `.env.local`，并确认以下配置正确：

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=123456
MYSQL_DATABASE=movie_ticket_system
```

### 4️⃣ 启动服务
```bash
npm run dev
```

访问：http://localhost:3000

## 默认账户

| 角色 | 用户名 | 密码 |
|------|--------|------|
| 管理员 | admin | admin123 |
| 普通用户 | customer1 | 123456 |
| 影院管理员 | cinema1 | 123456 |

## 技术栈

- Next.js 16
- TypeScript
- Tailwind CSS
- MySQL（`mysql2` 驱动）

## 常用命令

```bash
npm run dev
npm run lint
npm run build
npm start
```
