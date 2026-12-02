# BotFlow AI

Nền tảng tạo và quản lý chatbot trả lời khách hàng dựa trên tài liệu của doanh nghiệp (RAG — Retrieval-Augmented Generation), kèm widget nhúng vào website bất kỳ.

Sản phẩm hiện có **3 phần chạy được**: REST API (Fastify), dashboard quản trị (React), và widget chat (TypeScript thuần). Toàn bộ nội dung tài liệu dưới đây được mô tả theo code đang có trong repo.

---

## Mục lục

- [Stack thực tế](#stack-thực-tế)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Yêu cầu môi trường](#yêu-cầu-môi-trường)
- [Khởi động nhanh](#khởi-động-nhanh)
- [Biến môi trường](#biến-môi-trường)
- [Trạng thái tính năng](#trạng-thái-tính-năng)
- [Tài liệu](#tài-liệu)

---

## Stack thực tế

| Thành phần | Công nghệ | Ghi chú |
|---|---|---|
| Monorepo | pnpm workspace (`apps/*`) | `pnpm@9.1.0`, Node >= 20 |
| API | Node 20+, Fastify 5, TypeScript ESM | `"type": "module"`, import nội bộ có đuôi `.js` |
| Plugin API | `@fastify/cors`, `@fastify/jwt`, `fastify-plugin` | JWT Bearer, CORS theo allowlist |
| ORM | Drizzle ORM 0.38 + `pg` (node-postgres) | Schema tại `apps/api/src/db/schema.ts` |
| Hàng đợi | BullMQ 6 + ioredis 6 | Queue `rag-document-processing`, worker chạy trong tiến trình API |
| Validation | zod 3 | Mỗi route tự `safeParse`, không dùng schema validator của Fastify |
| Logging | pino (mặc định của Fastify) + `pino-pretty` | |
| Database | PostgreSQL 16 + extension `pgvector` | Image `pgvector/pgvector:pg16` |
| Cache/Queue backend | Redis 7 | `redis:7-alpine` |
| Web | React 19, react-router-dom 7, Vite 6 | Cổng dev 3000 |
| Styling web | Tailwind CSS 4 qua `@tailwindcss/vite` + `design-system.css` | Không có `tailwind.config.js`; cấu hình theme trong CSS (`@theme`) |
| Icon web | lucide-react | |
| Widget | TypeScript thuần + Shadow DOM, không framework | Vite build lib IIFE |
| LLM | Google Gemini qua REST (`generativelanguage.googleapis.com`) | Chat: `:streamGenerateContent?alt=sse`; Embedding: `gemini-embedding-001`, 768 chiều |

---

## Cấu trúc thư mục

```
botflow-ai/
├── apps/
│   ├── api/                          # @botflow-ai/api
│   │   ├── drizzle/
│   │   │   ├── 0002_sync-plan-enum.sql
│   │   │   ├── 0003_add_website_sources_api_keys.sql
│   │   │   └── meta/_journal.json    # lịch sử migration có version
│   │   ├── drizzle.config.ts         # drizzle-kit push / studio
│   │   ├── src/
│   │   │   ├── index.ts              # entry: đọc PORT/HOST, listen
│   │   │   ├── server.ts             # khởi tạo Fastify, plugin, route, error handler
│   │   │   ├── db/
│   │   │   │   ├── index.ts          # pool pg + drizzle instance
│   │   │   │   ├── schema.ts         # 12 bảng + 6 enum
│   │   │   │   └── seed-models.ts    # tạo & seed bảng ai_models
│   │   │   ├── plugins/
│   │   │   │   └── auth.ts           # decorate authenticate + requireWorkspaceRole
│   │   │   └── modules/
│   │   │       ├── auth/             # auth.routes.ts, auth.service.ts
│   │   │       ├── workspaces/       # workspaces.routes.ts, workspaces.service.ts
│   │   │       ├── models/           # models.routes.ts, models.service.ts
│   │   │       ├── chatbots/         # chatbots.routes.ts, chatbots.service.ts
│   │   │       ├── knowledge/        # RAG, website-crawler.ts, ingestion worker
│   │   │       ├── api-keys/         # quản lý API key theo chatbot/workspace
│   │   │       ├── client-api/       # REST chat cho mobile/backend tùy chỉnh
│   │   │       └── chat/             # chat.routes.ts, chat.service.ts
│   │   ├── test/                     # unit test (node:test qua tsx)
│   │   │   ├── chunker.test.ts       # chunkText + estimateTokens
│   │   │   ├── domain.test.ts        # normalizeDomain
│   │   │   └── website-crawler.test.ts
│   │   ├── test-e2e.ts               # script gọi thử API bằng tay (không phải test suite)
│   │   ├── tsconfig.json
│   │   ├── tsconfig.test.json        # cấu hình typecheck riêng cho test
│   │   └── package.json
│   ├── web/                          # @botflow-ai/web
│   │   ├── index.html
│   │   ├── src/
│   │   │   ├── main.tsx
│   │   │   ├── App.tsx               # route: /login, /, /chatbots/:id
│   │   │   ├── index.css             # @import "tailwindcss" + design-system.css
│   │   │   ├── design-system.css     # biến --bf-*, class botflow-*
│   │   │   ├── vite-env.d.ts
│   │   │   ├── components/DashboardLayout.tsx
│   │   │   ├── context/AuthContext.tsx
│   │   │   ├── lib/api.ts            # apiFetch + ApiError
│   │   │   ├── lib/models.ts         # fetchAiModels, getModelDisplayName
│   │   │   └── pages/
│   │   │       ├── LoginPage.tsx
│   │   │       ├── ChatbotsPage.tsx
│   │   │       └── ChatbotDetailPage.tsx
│   │   ├── .env.example              # mẫu VITE_API_URL, VITE_WIDGET_URL
│   │   ├── tsconfig.json
│   │   ├── vite.config.ts
│   │   └── package.json
│   └── widget/                       # @botflow-ai/widget
│       ├── index.html                # trang demo nhúng widget (dev)
│       ├── src/
│       │   ├── index.ts              # auto-init từ thẻ script + window.BotFlowWidget
│       │   ├── widget.ts             # mount UI trong Shadow DOM
│       │   ├── sse-client.ts         # gọi POST /api/v1/chat/stream, parse SSE
│       │   └── styles.ts             # sinh CSS string theo themeColor/position
│       ├── tsconfig.json
│       ├── vite.config.ts
│       └── package.json
├── docs/                             # SRS, TDD, DATABASE, API, DEPLOYMENT
├── infrastructure/
│   ├── docker/docker-compose.yml     # postgres + redis chạy được; api/web/worker thiếu Dockerfile
│   └── nginx/default.conf            # reverse proxy mẫu
├── package.json                      # script điều phối toàn monorepo
├── pnpm-workspace.yaml               # khai báo apps/* và packages/*
├── pnpm-lock.yaml
├── .env.example                      # mẫu biến môi trường cho API
└── .gitignore
```

Thư mục `packages/` hiện **rỗng** (gói shared cũ đã bị xoá), nhưng `pnpm-workspace.yaml` vẫn khai báo `packages/*`. Không có mã nguồn nào phụ thuộc vào gói shared nữa.

---

## Yêu cầu môi trường

| Thành phần | Phiên bản | Ghi chú |
|---|---|---|
| Node.js | >= 20.0.0 | Khai báo trong `engines` |
| pnpm | >= 9.0.0 | `packageManager: pnpm@9.1.0` |
| Docker + Docker Compose | bản có `docker compose` v2 | Chỉ dùng để chạy PostgreSQL và Redis |
| PostgreSQL | 16 + pgvector | Dùng image `pgvector/pgvector:pg16` |
| Redis | 7 | Dùng cho BullMQ |
| Gemini API key | — | Bắt buộc để chat và embedding hoạt động |

Không cần PHP, MySQL, Laravel, Vue hay bất kỳ runtime nào khác.

---

## Khởi động nhanh

```bash
# 1. Bật hạ tầng (chỉ postgres + redis; các service api/web/worker chưa có Dockerfile)
docker compose -f infrastructure/docker/docker-compose.yml up -d postgres redis

# 2. Cài dependency cho toàn workspace
pnpm install

# 3. Tạo file biến môi trường từ mẫu
cp .env.example apps/api/.env        # rồi điền JWT_SECRET và GEMINI_API_KEY
cp apps/web/.env.example apps/web/.env

# 4. Áp schema vào database dev
pnpm --filter @botflow-ai/api db:push

# 5. Seed model mặc định và cập nhật chatbot đang lưu model cũ
pnpm --filter @botflow-ai/api db:setup:models

# 6. Chạy API (3001) + web (3000) song song
pnpm dev

# 7. (tuỳ chọn) chạy widget dev server ở cổng 5174
pnpm dev:widget
```

Sau khi chạy:

| URL | Mô tả |
|---|---|
| http://localhost:3000 | Dashboard (đăng ký / đăng nhập, quản lý chatbot) |
| http://localhost:3001/health | Health check API |
| http://localhost:3001/api/v1 | Gốc các route nghiệp vụ |
| http://localhost:5174 | Trang demo nhúng widget |

Lưu ý về `dotenv`: API gọi `import 'dotenv/config'`, tức là đọc `.env` theo **thư mục làm việc hiện tại**. Khi chạy `pnpm --filter @botflow-ai/api dev`, CWD là `apps/api`, nên file được nạp là `apps/api/.env`. File `.env` ở gốc repo không được nạp trong trường hợp này — chỉ `.env.example` ở gốc là mẫu để sao chép.

Kiểm tra chất lượng:

```bash
pnpm typecheck   # tsc --noEmit cho api, web, widget
pnpm test        # 14 unit test: chunkText/estimateTokens và normalizeDomain
```

Các script gốc cần lưu ý:

| Script | Trạng thái |
|---|---|
| `build` | Chạy được: build lần lượt `api`, `web`, `widget` |
| `test` / `typecheck` | Chạy được: `pnpm -r --if-present test` và `typecheck` |
| `lint` | `pnpm -r --if-present lint` nhưng **không app nào định nghĩa script `lint`** — không có gì để chạy |
| `dev` | Dùng `&` (cú pháp shell POSIX), không chạy song song đúng trên PowerShell/cmd — dùng hai terminal với `pnpm dev:api` và `pnpm dev:web` |
| `docker:up` | Gọi `up -d` cho toàn bộ compose, sẽ thất bại vì `api`/`web`/`worker` thiếu Dockerfile — dùng `docker compose ... up -d postgres redis` |

---

## Biến môi trường

Biến của API (đặt trong `apps/api/.env`):

| Biến | Bắt buộc | Mặc định trong code | Mô tả |
|---|---|---|---|
| `PORT` | Không | `3001` | Cổng HTTP của API |
| `HOST` | Không | `0.0.0.0` | Địa chỉ bind |
| `DATABASE_URL` | Nên đặt | `postgresql://botflow:botflow_dev_password@localhost:5432/botflow_ai` | Chuỗi kết nối PostgreSQL (dùng chung cho `pg` và `drizzle-kit`) |
| `REDIS_URL` | Không | `redis://localhost:6379` | Kết nối Redis dùng chung cho BullMQ và rate limit widget |
| `JWT_SECRET` | **Có** | — | Thiếu biến này API ném lỗi ngay khi khởi động |
| `JWT_EXPIRES_IN` | Không | `7d` | Hạn của access token, truyền vào `@fastify/jwt` |
| `CORS_ORIGIN` | Không | `http://localhost:3000,http://localhost:5174` | Danh sách origin dashboard phân tách bằng dấu phẩy; widget còn kiểm tra domain riêng của chatbot |
| `TRUST_PROXY` | Không | — | Danh sách IP/CIDR của reverse proxy đáng tin cậy, phân tách bằng dấu phẩy; chỉ cấu hình nếu cần lấy IP client từ proxy |
| `GEMINI_API_KEY` | **Có** | — | Thiếu sẽ lỗi khi gọi chat/embedding; code cũng chấp nhận alias `GOOGLE_API_KEY` |
| `GEMINI_DEFAULT_MODEL` | Không | — | Có trong `.env` nhưng **hiện không được code đọc**; model mặc định đang hardcode là `gemini-4-hydrogen` |
| `GEMINI_EMBEDDING_MODEL` | Không | `gemini-embedding-001` | Model embedding |
| `NODE_ENV` | Không | — | `production` yêu cầu domain allowlist cho mọi endpoint widget và tắt bypass `localhost` |

Biến của web (đặt trong `apps/web/.env`):

| Biến | Mặc định | Mô tả |
|---|---|---|
| `VITE_API_URL` | `http://localhost:3001` | Base URL của API |
| `VITE_WIDGET_URL` | `http://localhost:5174` | Base URL để sinh mã nhúng widget |

Không còn biến `OPENAI_API_KEY` trong code. (File `infrastructure/docker/docker-compose.yml` vẫn còn khai báo biến này cho các service chưa chạy được — xem [DEPLOYMENT.md](docs/DEPLOYMENT.md).)

Mẫu `apps/api/.env` tối thiểu:

```dotenv
PORT=3001
HOST=0.0.0.0
DATABASE_URL=postgresql://botflow:botflow_dev_password@localhost:5432/botflow_ai
REDIS_URL=redis://localhost:6379
JWT_SECRET=change-me-in-production
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:3000,http://localhost:5174
GEMINI_API_KEY=<your-gemini-api-key>
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
```

---

## Trạng thái tính năng

### Đã có

| Nhóm | Chức năng |
|---|---|
| Xác thực | Đăng ký (tự tạo workspace + role `owner`), đăng nhập, JWT Bearer, `GET /auth/me` |
| Workspace | Tạo workspace, liệt kê workspace kèm role của user |
| Chatbot | CRUD, chọn model, cấu hình system prompt / temperature / max tokens (lưu DB và được dùng khi gọi Gemini) |
| Domain allowlist | Thêm/xoá domain được phép nhúng widget; kiểm tra `Origin`/`Referer` trên mọi endpoint widget công khai ở production |
| Knowledge | Tạo knowledge base, nạp text hoặc crawl HTML/sitemap cùng domain (giới hạn và chặn địa chỉ IP nội bộ), chunk + embed bất đồng bộ qua BullMQ, tìm kiếm cosine |
| Chat | Streaming SSE có citations; REST chat qua API key cho Edition/Premium; lưu hội thoại và tin nhắn, ghi `usage_logs` |
| Widget | Tự khởi tạo từ thẻ script, Shadow DOM, hiển thị citations, visitor id lưu localStorage |
| Dashboard | Danh sách/tạo chatbot, tab dữ liệu RAG (text và URL/Sitemap), cấu hình AI, domain allowlist, quản lý API key theo gói, khung test chat trực tiếp |

### Chưa có

| Nhóm | Chức năng còn thiếu |
|---|---|
| Flow | Flow editor, bảng `flows`/`nodes`/`edges`, engine thực thi luồng |
| Kênh | Tích hợp webhook Zalo OA/Facebook Messenger và Telegram (đã có REST chat API chung, chưa có connector theo kênh) |
| Thành viên | Mời/xoá thành viên, đổi role, chuyển quyền owner |
| Tài khoản | OAuth, quên mật khẩu, xác thực email |
| Hội thoại | API đọc lại lịch sử hội thoại, đóng hội thoại |
| Analytics | Dashboard thống kê, export CSV |
| Tài liệu | Upload PDF/DOCX, xử lý trang động cần JavaScript, xoá tài liệu/KB, retry tài liệu lỗi, xoá vector mồ côi |
| Widget | UI cấu hình giao diện widget (API đã nhận `widgetConfig` nhưng dashboard chưa có form) |
| Vận hành | Rate limiting, enforce quota token theo `monthly_token_limit`, phân trang, test tự động, CI, Dockerfile cho api/web/worker, migration có version |

---

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/SRS.md](docs/SRS.md) | Đặc tả yêu cầu chức năng và phi chức năng, đánh số FR/NFR kèm phạm vi triển khai |
| [docs/TDD.md](docs/TDD.md) | Kiến trúc, sơ đồ thành phần, mô tả module, luồng xử lý, contract SSE, bảo mật, quy ước thêm module |
| [docs/DATABASE.md](docs/DATABASE.md) | ERD, chi tiết 12 bảng, enum, index, ghi chú kỹ thuật, cách làm việc với schema |
| [docs/API.md](docs/API.md) | Danh sách endpoint, request/response thật, quy ước lỗi, SSE, ví dụ curl |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Hạ tầng, docker-compose, Nginx, chạy production, health check, backup, checklist |

---

## Giấy phép

Repo chưa có file `LICENSE`. Trước khi phát hành, cần bổ sung giấy phép phù hợp.
