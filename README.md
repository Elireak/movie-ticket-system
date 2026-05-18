# 电影票务系统

这是一个基于 Next.js、React、TypeScript 和 MySQL 的在线电影票务系统。项目围绕
“融合个性化推荐的电影票务系统”展开，覆盖普通用户购票、影院运营、平台管理、评论
互动、推荐反馈、电子票二维码核销等完整业务流程。

当前仓库已经切换为 MySQL 持久化，不再使用旧版 README 中描述的 JSON 文件作为主要
数据源。快速运行也可以参考 [QUICK_START.md](./QUICK_START.md)。

## 目录

- [项目定位](#项目定位)
- [功能概览](#功能概览)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [数据与持久化](#数据与持久化)
- [快速开始](#快速开始)
- [默认账号](#默认账号)
- [常用脚本](#常用脚本)
- [环境变量](#环境变量)
- [核心业务流程](#核心业务流程)
- [API 概览](#api-概览)
- [上传与静态资源](#上传与静态资源)
- [安全与部署注意事项](#安全与部署注意事项)
- [开发与维护约定](#开发与维护约定)
- [常见问题](#常见问题)

## 项目定位

系统面向三类角色：

- 普通用户：浏览电影、查看影院和场次、个性化推荐、选座购票、评价互动、查看订单和电子票。
- 影院管理员：提交影院认证、维护影院信息、管理排片、处理订单、核销电子票。
- 平台管理员：维护电影和演员资料、审核影院认证、管理用户和订单、查看平台统计数据。

项目的重点不只是完成购票流程，还包括用户行为数据沉淀、推荐结果展示与反馈、影评
互动、电子票二维码核销、后台治理等更接近真实票务平台的业务闭环。

## 功能概览

### 用户端

- 注册、登录、退出和会话保持，登录支持账号或邮箱。
- 个人资料编辑、头像上传、余额充值、账号注销。
- 电影列表、电影详情、演员信息、影院列表、影院详情。
- 按热映/即将上映、类型、评分、票房等维度浏览和排序电影。
- 首页推荐、个性化推荐理由展示、推荐反馈记录。
- 想看/看过状态记录，公开用户主页展示观影偏好和影评入口。
- 电影评论、评分、回复、点赞、我的评论定位跳转。
- 场次选择、座位选择、余额支付、订单查看、退款申请。
- 已支付订单生成电子票入口和二维码，扫码可进入电子票详情页。
- 通知中心用于接收订单、退款、影院审核等业务消息。

### 影院端

- 影院管理员提交影院认证资料并查看审核状态。
- 维护影院名称、地址、电话、影厅数量、简介和展示图片。
- 创建、编辑、取消放映场次，管理影片排期和价格。
- 查看本影院订单，按业务状态处理订单。
- 支持电子票二维码扫码核销，也保留手动核销能力。
- 后端接口会校验影院归属，影院管理员只能处理自己影院范围内的数据。

### 管理端

- 平台数据概览，包括用户、电影、影院、订单等运营信息。
- 电影资料维护，支持电影基础信息、评分、海报、预告片和演员关联。
- 演员资料维护，支持头像、简介、代表作品等内容管理。
- 影院认证审核，支持通过、拒绝和查看认证详情。
- 订单管理，支持搜索、筛选、详情查看和必要的状态处理。
- 用户管理，支持查看用户详情和管理员侧账号注销。
- 影院信息管理，支持查看和编辑已认证影院资料。
- 多个后台列表带分页和页大小控制，避免大数据量页面一次性渲染过重。

### 推荐与互动

- 推荐接口综合用户订单、评论评分、评论点赞、推荐反馈等行为信号。
- 未登录或行为不足时回退到热门电影推荐。
- 推荐结果包含推荐理由和分数，前端可以直接展示解释性文案。
- 用户可以对推荐结果进行反馈，反馈会进入后续推荐信号。

### 电子票与核销

- 已支付、已核销或已完成订单会生成签名 ticket token。
- 二维码内容指向公开电子票页面，并带有扫码核销参数。
- ticket token 使用 HMAC-SHA256 签名，避免用户篡改订单 ID。
- 影院管理员或平台管理员扫码后可核销订单，订单状态进入 `ticket_collected`。
- 核销接口具备幂等处理，重复扫码不会造成重复状态变更。

## 技术栈

| 层级 | 技术 |
| --- | --- |
| 前端框架 | Next.js 16 App Router、React 19 |
| 开发语言 | TypeScript |
| 样式 | Tailwind CSS v4、PostCSS |
| 后端接口 | Next.js Route Handlers |
| 数据库 | MySQL，驱动为 `mysql2` |
| 二维码 | `qrcode` |
| 代码质量 | ESLint、TypeScript 类型检查 |
| 包管理 | npm |

## 项目结构

```text
.
├── src/
│   ├── app/                         # Next.js App Router 页面和 API
│   │   ├── api/                     # 后端接口
│   │   ├── admin/                   # 平台管理后台
│   │   ├── booking/                 # 选座购票
│   │   ├── cinema/                  # 影院管理工作台
│   │   ├── cinemas/                 # 影院列表和详情
│   │   ├── movies/                  # 电影列表和详情
│   │   ├── orders/                  # 用户订单
│   │   ├── profile/                 # 个人中心
│   │   ├── tickets/[token]/         # 电子票扫码详情页
│   │   └── users/[id]/              # 公开用户主页
│   ├── components/                  # 可复用 React 组件
│   ├── contexts/                    # 全局上下文，例如 AuthContext
│   ├── lib/                         # 领域逻辑、数据访问、票据签名、上传工具
│   └── types/                       # 业务实体 TypeScript 类型
├── public/                          # 静态资源和上传文件目录
│   └── uploads/                     # 运行期上传或本地覆盖资源
├── docs/                            # 项目记忆、设计说明和维护文档
├── CHANGELOG.md                     # 变更日志
├── QUICK_START.md                   # 快速启动说明
├── package.json                     # npm 脚本和依赖
└── .env.example                     # 环境变量示例
```

## 数据与持久化

项目通过 `src/lib/data.ts` 维护核心业务数据和派生字段，通过 `src/lib/dataStore.ts`
和 `src/lib/mysql.ts` 将数据持久化到 MySQL。

当前物理存储采用“按实体类型分表 + JSON 字段保存实体快照”的方式。每张表通常包含：

- `id`：实体 ID。
- `data`：MySQL JSON 字段，保存完整业务对象快照。
- `updated_at`：最后更新时间。

主要数据表包括：

- `users`：用户、角色、余额、认证状态、账号状态。
- `movies`：电影资料、评分、票房、海报、预告片、演员关联。
- `actors`：演员资料。
- `cinemas`：影院资料和认证信息。
- `screenings`：放映场次。
- `seats`：座位和占用状态。
- `orders`：订单、支付、退款、核销状态。
- `reviews`：电影评论和用户评分。
- `review_replies`：评论回复。
- `movie_watch_statuses`：想看/看过记录。
- `recommendation_feedbacks`：推荐反馈。
- `notifications`：站内通知。

首次运行时，系统会加载内置演示数据，便于直接体验用户、影院和管理员流程。已有
MySQL 数据时，系统会优先使用持久化数据。

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 创建 MySQL 数据库

```sql
CREATE DATABASE movie_ticket_system
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;
```

### 3. 配置环境变量

Windows PowerShell：

```powershell
Copy-Item .env.example .env.local
```

macOS / Linux：

```bash
cp .env.example .env.local
```

然后根据本机 MySQL 修改 `.env.local`：

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=123456
MYSQL_DATABASE=movie_ticket_system
```

生产环境还应配置强随机值：

```env
TICKET_QR_SECRET=replace-with-a-long-random-secret
```

### 4. 启动开发服务器

```bash
npm run dev
```

浏览器访问：

```text
http://localhost:3000
```

## 默认账号

| 角色 | 登录账号 | 邮箱 | 密码 | 常用入口 |
| --- | --- | --- | --- | --- |
| 平台管理员 | `admin` | `admin@example.com` | `admin123` | `/admin` |
| 普通用户 | `customer1` | `customer@example.com` | `123456` | `/movies`、`/orders` |
| 影院管理员 | `cinema1` | `cinema@example.com` | `123456` | `/cinema` |

登录接口支持使用账号或邮箱。演示密码仅用于本地开发，部署前应修改默认账号或禁用演示
数据。

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run lint` | 执行 ESLint 检查 |
| `npm run build` | 构建生产版本 |
| `npm start` | 启动已构建的生产服务 |

当前 `package.json` 没有配置 `npm test`。如果后续补充自动化测试，应同步更新本 README、
`CHANGELOG.md` 和 `docs/PROJECT_MEMORY.md`。

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `MYSQL_HOST` | 是 | MySQL 主机，默认可用 `127.0.0.1` |
| `MYSQL_PORT` | 是 | MySQL 端口，通常为 `3306` |
| `MYSQL_USER` | 是 | MySQL 用户名 |
| `MYSQL_PASSWORD` | 是 | MySQL 密码 |
| `MYSQL_DATABASE` | 是 | 数据库名称，默认示例为 `movie_ticket_system` |
| `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | 否 | 部署平台如使用 `DB_*` 命名，可作为兼容配置 |
| `TICKET_QR_SECRET` | 生产必填 | 电子票 token 签名密钥，本地未配置时会使用开发默认值 |
| `NEXT_PUBLIC_MAX_UPLOAD_SIZE` | 否 | 前端上传大小提示和限制 |
| `NEXT_BODY_SIZE_LIMIT` | 否 | Next.js 请求体大小限制 |
| `NODE_OPTIONS` | 否 | Node.js 运行参数，例如提高内存限制 |
| `NEXT_TELEMETRY_DISABLED` | 否 | 是否关闭 Next.js telemetry |

## 核心业务流程

### 认证与权限

- `src/app/api/auth/login` 登录后写入会话。
- `src/app/api/auth/me` 用于前端恢复当前用户状态。
- `src/contexts/AuthContext.tsx` 在客户端集中管理登录态。
- 用户角色包括普通用户、影院管理员和平台管理员。
- 账号注销采用软注销：历史订单和评论保留，账号、邮箱、手机号会匿名化并释放复用。

### 电影浏览与评分

- 电影列表和详情由 `src/app/movies/**` 提供。
- 电影评分拆分为平台维护评分和用户评论聚合评分。
- 列表支持按平台评分、用户评分、票房等维度排序。
- 电影详情页展示评论、回复、点赞、想看/看过状态和可购场次。

### 个性化推荐

- 推荐接口位于 `src/app/api/recommendations/route.ts`。
- 反馈接口位于 `src/app/api/recommendations/feedback/route.ts`。
- 推荐信号包括订单、评论评分、评论点赞、推荐反馈等。
- 推荐结果会返回推荐理由，便于前端解释“为什么推荐这部电影”。

### 购票、订单与退款

- 用户从电影详情或场次入口进入 `booking` 页面。
- 系统根据场次展示座位图，用户选择座位后创建订单。
- 支付使用账户余额模拟，支付成功后座位会被占用。
- 订单页支持查看详情、申请退款、查看电子票。
- 退款手续费由退款相关接口计算，完成订单不可随意退款。

### 电子票二维码核销

- 订单接口会为可用订单返回 `ticketToken`。
- `/api/tickets/[token]` 返回电子票详情。
- `/api/tickets/[token]/qr` 生成可扫码二维码。
- `/tickets/[token]` 是用户或运营人员扫码后看到的电子票页面。
- `/api/tickets/[token]/consume` 用于影院或管理员核销。

### 影院运营

- 影院管理员在 `/cinema` 提交认证并等待管理员审核。
- 审核通过后可以维护影院信息、创建和编辑放映场次。
- 影院端订单列表只展示本影院范围内的数据。
- 影院端可以通过扫码或手动方式完成订单核销。

### 平台管理

- `/admin` 提供平台级管理入口。
- 管理员可以维护电影、演员、影院认证、订单、用户和影院资料。
- 后台多个列表具备搜索、筛选、分页和详情查看能力。
- 管理端可处理账号注销，但不直接删除历史业务记录。

## API 概览

| 模块 | 主要接口 |
| --- | --- |
| 认证 | `/api/auth/login`、`/api/auth/register`、`/api/auth/me`、`/api/auth/logout` |
| 电影 | `/api/movies`、`/api/movies/[id]`、`/api/actors`、`/api/actors/[id]` |
| 影院 | `/api/cinemas`、`/api/cinemas/[id]`、`/api/cinema/info`、`/api/cinema/verification` |
| 场次 | `/api/screenings`、`/api/screenings/[id]` |
| 订单 | `/api/orders`、`/api/orders/[id]`、`/api/orders/[id]/refund`、`/api/orders/[id]/refund-fee` |
| 评论 | `/api/reviews`、`/api/reviews/[id]/replies`、`/api/reviews/[id]/like` |
| 观影状态 | `/api/movie-watch-status` |
| 推荐 | `/api/recommendations`、`/api/recommendations/feedback` |
| 电子票 | `/api/tickets/[token]`、`/api/tickets/[token]/qr`、`/api/tickets/[token]/consume` |
| 通知 | `/api/notifications` |
| 用户 | `/api/user/avatar`、`/api/user/balance`、`/api/user/account`、`/api/public/users/[id]` |
| 管理 | `/api/admin/users`、`/api/admin/users/[id]`、`/api/admin/stats` |
| 上传 | `/api/upload-simple`、`/api/uploads/[...path]` |

具体请求体和返回结构以对应 `route.ts` 文件为准。

## 上传与静态资源

- 上传接口会把海报、头像、影院图片、认证材料等文件保存到 `public/uploads` 相关目录。
- `src/lib/uploadUtils.ts` 负责上传文件名、类型和路径处理。
- `src/lib/data.ts` 支持本地资源覆盖：如果 `public/uploads/posters/` 或
  `public/uploads/actors/` 中存在匹配文件，初始化时会优先绑定本地图片。
- `/api/uploads/[...path]` 用于安全地读取上传资源。
- 上传大小受 `NEXT_PUBLIC_MAX_UPLOAD_SIZE`、`NEXT_BODY_SIZE_LIMIT` 和运行环境限制影响。

## 安全与部署注意事项

- 不要提交 `.env.local`、数据库密码、生产密钥或真实用户数据。
- 生产环境必须设置高强度 `TICKET_QR_SECRET`，避免使用本地开发默认值。
- 默认演示账号只适合开发和演示，正式部署前应修改密码或移除。
- MySQL 用户应只授予当前数据库所需权限，避免使用高权限账号部署。
- 电子票核销接口会校验角色和影院归属，修改相关逻辑时必须保留权限边界。
- 当前 JSON 字段实体快照方案便于快速开发；如果数据规模扩大，可逐步演进为规范化表结构。
- 构建时可能出现 `baseline-browser-mapping` stale-data 警告，当前属于非阻塞提示。

## 开发与维护约定

- 主要源码放在 `src/`，测试文件后续应放在 `tests/`。
- 非平凡变更需要更新 `CHANGELOG.md` 和 `docs/PROJECT_MEMORY.md`。
- 新增环境变量时同步更新 `.env.example` 和本 README。
- 新增用户可见流程时同步补充“核心业务流程”或“API 概览”。
- 提交前至少运行 `npm run lint`；涉及构建、路由或类型变更时运行 `npm run build`。

## 常见问题

### 启动时报 MySQL 连接失败怎么办？

确认 MySQL 服务已启动，`.env.local` 中的主机、端口、用户名、密码和数据库名正确，并且
已经创建 `movie_ticket_system` 数据库。

### 页面没有显示演示数据怎么办？

先确认应用连接的是正确数据库。若数据库中已有旧数据，系统会优先加载旧数据；可以备份
后清空相关表，再重新启动开发服务生成演示数据。

### 可以继续使用 JSON 文件存储吗？

当前主线已经迁移到 MySQL。旧版本地 JSON 文件存储和初始化脚本说明已不适用于当前
项目。

### 为什么没有 `npm test`？

当前项目还没有统一测试脚本。现有验证主要依赖 `npm run lint` 和 `npm run build`。后续
补充测试时应把脚本加入 `package.json` 并更新文档。

### 如何修改默认端口？

Next.js 默认使用 3000 端口。可以在启动时指定端口，例如：

```bash
npm run dev -- -p 3001
```

或在生产启动时由部署平台设置 `PORT`。

## 相关文档

- [QUICK_START.md](./QUICK_START.md)：最短启动路径。
- [CHANGELOG.md](./CHANGELOG.md)：项目变更记录。
- [docs/PROJECT_MEMORY.md](./docs/PROJECT_MEMORY.md)：当前架构、决策和已知缺口。
