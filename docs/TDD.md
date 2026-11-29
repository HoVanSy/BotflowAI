# TDD — Thiết kế kỹ thuật BotFlow AI

| Mục | Giá trị |
|---|---|
| Phiên bản tài liệu | 2.0 |
| Phạm vi | `apps/api`, `apps/web`, `apps/widget`, `infrastructure/` |
| Căn cứ | Mã nguồn hiện tại (xem đường dẫn file trong từng mục) |
| Liên quan | [SRS.md](SRS.md), [DATABASE.md](DATABASE.md), [API.md](API.md), [DEPLOYMENT.md](DEPLOYMENT.md) |

---

## 1. Kiến trúc tổng thể

Hệ thống gồm 3 tiến trình độc lập về mã nguồn nhưng dùng chung một API, cộng 2 dịch vụ hạ tầng và 1 dịch vụ ngoài.

```
┌──────────────────┐            ┌────────────────────────┐
│  Dashboard web   │            │  Website của khách     │
│  React 19 (3000) │            │  + widget IIFE (5174)  │
└────────┬─────────┘            └───────────┬────────────┘
         │ fetch JSON + SSE                 │ fetch JSON + SSE
         │ Authorization: Bearer <JWT>      │ (không JWT)
         │ x-workspace-id: <uuid>           │ Origin/Referer
         └────────────────┬─────────────────┘
                          ▼
              ┌───────────────────────────┐
              │  API — Fastify 5 (3001)   │
              │  ─────────────────────    │
              │  @fastify/cors            │
              │  @fastify/jwt (plugin)    │
              │  /api/v1/{auth,workspaces,│
              │    models,chatbots,       │
              │    knowledge,chat}        │
              │  /health                  │
              │  error handler toàn cục   │
              └───┬──────────────┬────────┘
                  │              │
      ┌───────────▼────┐    ┌────▼──────────────────┐
      │ PostgreSQL 16  │    │ Redis 7               │
      │ + pgvector     │    │ queue: rag-document-  │
      │ 12 bảng        │    │ processing (BullMQ 6) │
      └────────────────┘    └────┬──────────────────┘
                                 │ job
                        ┌────────▼──────────────┐      ┌──────────────────────────┐
                        │ RAG Worker            │─────▶│ Google Gemini REST       │
                        │ chạy trong tiến trình │      │ embedContent             │
                        │ API (startRagWorker)  │      │ streamGenerateContent    │
                        └───────────────────────┘      └──────────────────────────┘
```

Đặc điểm kiến trúc cần lưu ý:

1. **Một tiến trình Node duy nhất** phục vụ HTTP và xử lý job nền. `startRagWorker()` được gọi ngay khi import `server.ts`, nên không thể scale API ngang mà không nhân bản worker.
2. **Không có tầng trung gian** (repository pattern, DI container). Route gọi thẳng service, service gọi thẳng Drizzle.
3. **Không có migration có version.** Schema được áp bằng `drizzle-kit push`; cột `vector(768)` được tạo bằng `ALTER TABLE` lúc runtime.
4. **Widget và dashboard không chia sẻ mã.** Không còn package `shared`; kiểu dữ liệu được khai báo lại ở từng app.

---

## 2. Mô tả module backend

Đường dẫn gốc: `apps/api/src`.

| File | Trách nhiệm | Điểm cần biết |
|---|---|---|
| `index.ts` | Entry point: đọc `PORT` (mặc định 3001), `HOST` (mặc định `0.0.0.0`), gọi `app.listen`, log URL, `process.exit(1)` nếu lỗi | Không chứa logic nghiệp vụ |
| `server.ts` | Tạo instance Fastify với logger `pino-pretty`; đăng ký CORS, auth plugin, 6 nhóm route; khai báo `/health`; `setErrorHandler` toàn cục; gọi `startRagWorker()` | Là nơi duy nhất khai báo prefix `/api/v1` |
| `db/index.ts` | Tạo `pg.Pool` từ `DATABASE_URL` và export `db = drizzle(pool, { schema })` + `pool` | Có fallback connection string khi thiếu biến môi trường |
| `db/schema.ts` | 12 bảng, 6 enum, index; export type `$inferSelect`/`$inferInsert` | `document_chunks.embedding` khai báo `text` (xem DATABASE.md) |
| `db/seed-models.ts` | Script `db:setup:models`: `CREATE TABLE IF NOT EXISTS ai_models` rồi upsert model mặc định | Dùng `pool.query` thô, không qua Drizzle |
| `plugins/auth.ts` | Đăng ký `@fastify/jwt` với `JWT_SECRET` + `expiresIn`; decorate `fastify.authenticate` (verify JWT, 401 nếu lỗi) và `fastify.requireWorkspaceRole(workspaceId, userId, roles)` (403 nếu không phải thành viên hoặc thiếu role) | Ném lỗi có `statusCode = 403` để error handler toàn cục xử lý |
| `modules/auth/auth.routes.ts` | 3 route: register (201), login (200), me (200) | Validate bằng zod, trả `ValidationError` + `details` khi sai |
| `modules/auth/auth.service.ts` | `registerUser` (transaction: user + workspace + member owner), `loginUser`, `getCurrentUser`, `hashPassword`/`verifyPassword` (scrypt) | Chuẩn hoá email về lowercase, trim |
| `modules/workspaces/workspaces.routes.ts` | `GET /`, `POST /`; hook `preHandler: authenticate` | Trả `{workspaces}` và `{workspace}` |
| `modules/workspaces/workspaces.service.ts` | `listUserWorkspaces` (join `workspace_members` để lấy `role`), `createWorkspace` (transaction, gán owner) | Slug sinh bằng `createUniqueSlug` |
| `modules/models/models.routes.ts` | `GET /` trả model đang bật | Yêu cầu JWT |
| `modules/models/models.service.ts` | `DEFAULT_MODEL_ID = 'gemini-4-hydrogen'`, `listActiveModels`, `seedDefaultModel` (upsert + chuyển chatbot/model cũ) | Hằng số này được dùng làm model mặc định khi tạo chatbot; chạy seed để cập nhật dữ liệu model cũ |
| `modules/chatbots/chatbots.routes.ts` | 8 route CRUD + domain; hàm `resolveWorkspaceId` dùng chung | Trả 400 `ValidationError` (không kèm `details` ở các route có nhiều nguồn tham số) |
| `modules/chatbots/chatbots.service.ts` | `createChatbot`, `listChatbotsByWorkspace`, `getChatbotInWorkspace` (404 nếu khác workspace), `updateChatbotInWorkspace` (merge `widgetConfig`), `deleteChatbotInWorkspace`, CRUD domain, `normalizeDomain` | Mọi thao tác ghi đều lọc theo `workspaceId` |
| `modules/knowledge/knowledge.routes.ts` | `GET|POST /bases`, `POST /documents/text` (202), `GET /documents`, `POST /search` | `documents/text` trả 202 vì xử lý là bất đồng bộ |
| `modules/knowledge/rag.service.ts` | Queue/Worker BullMQ, `runDocumentIngestion`, `createKnowledgeBase`, `listKnowledgeBases`, `ingestRawTextDocument`, `listDocumentsInWorkspace`, `searchSimilarChunks` | Khởi tạo `CREATE EXTENSION vector` + `ALTER COLUMN embedding TYPE vector(768)` trong `startRagWorker` |
| `modules/knowledge/chunker.ts` | `estimateTokens` (≈ ký tự / 4), `chunkText` (800 ký tự, overlap 120, ưu tiên ranh giới đoạn/dòng/câu) | Thuần hàm, không phụ thuộc DB |
| `modules/knowledge/embeddings.ts` | `embedSingleText` (Gemini `embedContent`, 768 chiều), `embedTextsBatch` (gọi tuần tự, ghi `usage_logs`) | Kiểm tra chính xác độ dài vector, sai thì ném lỗi |
| `modules/chat/chat.routes.ts` | `GET /widget-config/:chatbotId` (công khai), `POST /stream` (công khai, SSE) | Dùng `reply.hijack()` + ghi trực tiếp `reply.raw` |
| `modules/chat/chat.service.ts` | `getPublicWidgetConfig`, `streamRagReply` (kiểm tra chatbot/domain, lưu tin nhắn, retrieval, gọi Gemini, ghi usage), `getOrCreateConversation`, `getRecentHistory`, `saveMessage`, `verifyDomainAllowlist` | Retry 3 lần cho 503/429; lọc part `thought` |

### 2.1. Frontend web

| File | Trách nhiệm |
|---|---|
| `apps/web/src/main.tsx` | Mount React vào `#root`, import `index.css` |
| `apps/web/src/App.tsx` | Router: `/login`, `/` (ChatbotsPage), `/chatbots/:id` (ChatbotDetailPage), `*` → `/`. `ProtectedRoute` chặn khi không có user và không có token |
| `apps/web/src/context/AuthContext.tsx` | Giữ `user`, `workspaces`, `currentWorkspace`; `login`/`register`/`logout`/`selectWorkspace`; lưu `botflow_token`, `botflow_workspace_id`, `botflow_user` vào localStorage |
| `apps/web/src/lib/api.ts` | `apiFetch` gắn `Authorization` + `x-workspace-id`, tự redirect `/login` khi 401, ném `ApiError` |
| `apps/web/src/lib/models.ts` | `fetchAiModels`, `getModelDisplayName` |
| `apps/web/src/components/DashboardLayout.tsx` | Sidebar (desktop) / drawer (mobile), workspace switcher, nav, nút đăng xuất |
| `apps/web/src/pages/*` | LoginPage (login/register), ChatbotsPage (danh sách + modal tạo + modal mã nhúng), ChatbotDetailPage (3 tab + test chat) |
| `apps/web/src/design-system.css` | Biến `--bf-*`, class `botflow-page`, `botflow-page-header`, `botflow-page-toolbar`, `botflow-settings-tabs`, `botflow-settings-tab`, `botflow-card-grid`, `botflow-detail-grid`, `botflow-live-preview`, `botflow-danger-button`, `botflow-empty-state`; media query 640/840/1024/1280px |

Tailwind CSS 4 được cấu hình **trong CSS** (`@theme` trong `design-system.css`), không có `tailwind.config.js`. `index.css` chỉ gồm `@import "tailwindcss"` và `@import "./design-system.css"`.

### 2.2. Widget

| File | Trách nhiệm |
|---|---|
| `src/index.ts` | Gán `window.BotFlowWidget.init`, tự khởi tạo từ `document.currentScript` hoặc `script[data-chatbot-id]`; chờ `DOMContentLoaded` nếu tài liệu còn đang tải |
| `src/widget.ts` | `mountBotFlowWidget({chatbotId, apiUrl})`: xoá host cũ, lấy visitor id, tải widget config, dựng Shadow DOM (`#botflow-widget-host`), dựng header/messages/form/launcher, xử lý submit và stream |
| `src/sse-client.ts` | `streamChatMessage` gọi `POST /api/v1/chat/stream`, đọc body bằng `getReader()`, parse `event:`/`data:`, gọi `onToken`/`onDone`/`onError` |
| `src/styles.ts` | `createWidgetStyles(themeColor, position)` trả CSS string với `:host { all: initial }` |

Build: `vite build` với `build.lib` (entry `src/index.ts`, name `BotFlowWidget`, format `iife`, `inlineDynamicImports`, minify esbuild) → `dist/botflow-widget.iife.js`.

---

## 3. Luồng xử lý

### 3.1. Luồng đăng ký

```
Client                      auth.routes            auth.service              PostgreSQL
  │ POST /auth/register          │                       │                        │
  ├─────────────────────────────▶│                       │                        │
  │                              │ zod.safeParse         │                        │
  │                              │ sai → 400 ValidationError + details             │
  │                              ├──────────────────────▶│                        │
  │                              │                       │ SELECT users by email  │
  │                              │                       ├───────────────────────▶│
  │                              │                       │◀── có → 409 ───────────┤
  │                              │                       │ BEGIN                  │
  │                              │                       │ INSERT users           │
  │                              │                       │ INSERT workspaces      │
  │                              │                       │ INSERT workspace_members (owner)
  │                              │                       │ COMMIT                 │
  │                              │◀── {user, defaultWorkspace}                    │
  │                              │ reply.jwtSign({sub,email})                     │
  │◀── 201 {accessToken, user, defaultWorkspace} ────────────────────────────────┤
```

Chi tiết đáng chú ý:

- `user` trả về chỉ gồm `id`, `email`, `fullName`, `createdAt` (không có `passwordHash`).
- `defaultWorkspace` là **toàn bộ bản ghi** workspace vừa tạo (gồm `id`, `name`, `slug`, `plan`, `monthlyTokenLimit`, `settings`, `createdAt`, `updatedAt`).
- `JWT_EXPIRES_IN` được áp ở tầng plugin, nên mọi `jwtSign` đều có hạn.

### 3.2. Luồng xác thực và phân quyền một request nghiệp vụ

```
Request có Authorization: Bearer <token>
  │
  ├─ preHandler fastify.authenticate
  │    └─ request.jwtVerify()  → sai/hết hạn → 401 {error:'Unauthorized', message:'Invalid or expired token'}
  │
  ├─ Route tự validate tham số (zod safeParse) → sai → 400 {error:'ValidationError', details}
  │
  ├─ resolveWorkspaceId(userId, query.workspaceId, headers['x-workspace-id'])
  │    ├─ có query/header  → dùng giá trị đó (phải là uuid)
  │    └─ không có          → listUserWorkspaces(userId)[0]; rỗng → lỗi 400 'No workspace found for current user'
  │
  ├─ fastify.requireWorkspaceRole(workspaceId, userId, roles)
  │    ├─ không là thành viên → 403 'Forbidden: You are not a member of this workspace'
  │    └─ role không nằm trong danh sách → 403 'Forbidden: Insufficient workspace permissions'
  │
  └─ Service truy vấn DB, luôn kèm điều kiện workspaceId
```

Ma trận quyền theo route (chi tiết ở [API.md](API.md)):

| Nhóm route | Role tối thiểu |
|---|---|
| `GET /chatbots`, `GET /chatbots/:id`, `GET .../domains` | `member` |
| `POST/PATCH/DELETE /chatbots`, `POST/DELETE .../domains` | `admin` |
| `GET /knowledge/*`, `POST /knowledge/search` | `member` |
| `POST /knowledge/bases`, `POST /knowledge/documents/text` | `admin` |
| `GET/POST /workspaces` | Chỉ cần JWT (không kiểm tra role) |
| `GET /models` | Chỉ cần JWT |
| `POST /chat/stream`, `GET /chat/widget-config/:id` | Công khai + domain allowlist |

### 3.3. Luồng nạp tài liệu (ingest)

```
Dashboard                        API (HTTP)                     Redis/BullMQ        Worker            Gemini
   │ POST /knowledge/documents/text   │                              │                │                 │
   ├─────────────────────────────────▶│                              │                │                 │
   │                                  │ requireWorkspaceRole(admin)  │                │                 │
   │                                  │ getChatbotInWorkspace        │                │                 │
   │                                  │ kiểm tra KB thuộc chatbot    │                │                 │
   │                                  │ INSERT documents(status=pending, raw_text=content)
   │                                  │ queue.add('process-document',{documentId,workspaceId,chatbotId,rawContent})
   │◀── 202 {document, queued:true} ──┤                              │                │                 │
   │                                  │                              │── job ────────▶│                 │
   │                                  │                              │                │ UPDATE documents SET status='processing'
   │                                  │                              │                │ chunkText(rawContent)
   │                                  │                              │                │ rỗng → ném lỗi
   │                                  │                              │                │ embedTextsBatch (tuần tự từng chunk)
   │                                  │                              │                │───────────────▶ │ POST embedContent
   │                                  │                              │                │◀── vector 768 ──┤
   │                                  │                              │                │ INSERT usage_logs (tokens ước lượng)
   │                                  │                              │                │ BEGIN
   │                                  │                              │                │ DELETE chunks của document
   │                                  │                              │                │ INSERT chunks (embedding = '[..]')
   │                                  │                              │                │ UPDATE documents status='ready'
   │                                  │                              │                │ COMMIT
   │                                  │                              │                │ lỗi → UPDATE status='error' + throw (retry 3 lần)
   │ GET /knowledge/documents (poll)  │                              │                │                 │
   ├─────────────────────────────────▶│ đọc documents + status       │                │                 │
```

Ghi chú kỹ thuật:

- `raw_text` lưu **toàn bộ** nội dung đã gửi, trùng lặp với nội dung các chunk.
- Vector được ghi dưới dạng literal chuỗi `[v1,v2,...]`, PostgreSQL tự cast sang `vector` nhờ kiểu cột đã được `ALTER`.
- Worker `concurrency: 2`; job giữ 200 bản ghi hoàn thành/thất bại gần nhất.
- `documents.status` là nguồn duy nhất để dashboard biết tiến độ (không có bảng job).

### 3.4. Luồng chat streaming (RAG)

```
Widget / Dashboard                chat.routes                  chat.service                    Gemini
   │ POST /api/v1/chat/stream         │                             │                             │
   ├─────────────────────────────────▶│ zod: chatbotId(uuid), sessionId(≤255), message(1..8000)
   │                                  │ sai → 400 JSON ValidationError (chưa hijack)
   │                                  │ reply.hijack(); writeHead(200, text/event-stream,
   │                                  │   Cache-Control: no-cache, no-transform,
   │                                  │   Connection: keep-alive, X-Accel-Buffering: no,
   │                                  │   Access-Control-Allow-Origin: <origin|*>)
   │                                  ├────────────────────────────▶│
   │                                  │                             │ SELECT chatbots by id → 404 nếu không có
   │                                  │                             │ status !== 'active' → 403
   │                                  │                             │ verifyDomainAllowlist(origin/referer)
   │                                  │                             │ getOrCreateConversation(chatbotId, sessionId)
   │                                  │                             │ saveMessage(user, tokens ước lượng)
   │                                  │                             │ getRecentHistory(8)
   │                                  │                             │ searchSimilarChunks(query, limit 5)
   │                                  │                             │   └─ embedSingleText(RETRIEVAL_QUERY) ──▶ │
   │                                  │                             │   └─ SELECT ... ORDER BY embedding <=> query LIMIT 5
   │                                  │                             │ ghép systemInstruction + khối tài liệu
   │                                  │                             │ POST streamGenerateContent?alt=sse ───────▶ │
   │                                  │◀─ onToken(delta) ───────────┤◀── data: {...parts} ───────────────────────┤
   │◀── event: token / data {"text":".."}                          │ (bỏ part có thought=true)                   │
   │                                  │                             │ hết stream → saveMessage(assistant)
   │                                  │                             │ INSERT usage_logs
   │                                  │◀─ meta {conversationId,...}─┤
   │◀── event: done / data {...}      │                             │
   │◀── (nếu lỗi) event: error / data {"message":".."}             │
   │◀── đóng kết nối (reply.raw.end())                              │
```

Chi tiết triển khai:

- Parse SSE của Gemini theo dòng: gom buffer, tách theo `\n`, bỏ dòng không bắt đầu bằng `data:`, parse JSON, lấy `candidates[0].content.parts`, lọc `thought`, nối các `text`.
- Mọi lỗi sau khi hijack đều được gửi bằng `event: error`, HTTP status vẫn là 200 (đây là hệ quả của SSE, client phải đọc event).
- `responseTimeMs` tính từ lúc vào `streamRagReply` tới khi stream kết thúc.
- `tokensUsed` = token ước lượng của câu hỏi + token ước lượng của câu trả lời (không dùng `usageMetadata` của Gemini).
- Lịch sử được gửi lại dưới dạng `contents` với role `user`/`model`; **không** gửi lại citations của các lượt trước.

---

## 4. Contract SSE

### 4.1. Header phản hồi

| Header | Giá trị |
|---|---|
| `Content-Type` | `text/event-stream; charset=utf-8` |
| `Cache-Control` | `no-cache, no-transform` |
| `Connection` | `keep-alive` |
| `X-Accel-Buffering` | `no` (chặn Nginx đệm) |
| `Access-Control-Allow-Origin` | Origin của request, hoặc `*` nếu không có |

### 4.2. Sự kiện

| Event | Data | Khi nào |
|---|---|---|
| `token` | `{"text":"..."}` | Mỗi delta text từ Gemini (có thể gộp nhiều part) |
| `done` | `{"conversationId":"uuid","messageId":"uuid","responseTimeMs":1234,"tokensUsed":456,"citations":[{"documentId":"uuid","filename":"faq.md","similarity":0.8231}]}` | Stream kết thúc bình thường |
| `error` | `{"message":"..."}` | Lỗi chatbot/domain/Gemini trong quá trình stream |

### 4.3. Định dạng trên dây

```
event: token
data: {"text":"Xin "}

event: token
data: {"text":"chào"}

event: done
data: {"conversationId":"...","messageId":"...","responseTimeMs":2310,"tokensUsed":512,"citations":[{"documentId":"...","filename":"bang-gia.md","similarity":0.8123}]}

```

Mỗi sự kiện gồm đúng 2 dòng (`event:` và `data:`) và kết thúc bằng một dòng trống. Client phải parse theo khối, không giả định một khung TCP chứa trọn một sự kiện — cả dashboard (`ChatbotDetailPage.tsx`) và widget (`sse-client.ts`) đều đệm buffer và tách theo `\n`.

### 4.4. Trạng thái HTTP trước khi stream

| Trường hợp | Phản hồi |
|---|---|
| Body sai schema | `400` JSON `{error:'ValidationError', details}` |
| Body hợp lệ | `200` SSE; mọi lỗi nghiệp vụ đi qua `event: error` |

---

## 5. Mô hình bảo mật

### 5.1. Xác thực

- JWT HS256 do `@fastify/jwt` ký, payload `{sub, email}`, hạn `JWT_EXPIRES_IN` (mặc định `7d`).
- Secret lấy từ `JWT_SECRET`; thiếu biến này plugin ném lỗi và API không khởi động (fail-fast).
- Không có refresh token, không có danh sách thu hồi: token còn hạn thì còn dùng được.
- Mật khẩu: `scrypt` (N mặc định của Node), salt 16 byte ngẫu nhiên, so sánh `timingSafeEqual`.

### 5.2. Phân quyền

- Phân quyền theo **workspace**, không theo tổ chức. Một user có thể thuộc nhiều workspace với role khác nhau.
- Kiểm tra quyền tập trung ở `fastify.requireWorkspaceRole`; mọi service truy vấn đều thêm điều kiện `workspaceId` để tránh IDOR.
- Không có role toàn hệ thống (không có super-admin).

### 5.3. Bề mặt công khai

Hai endpoint không yêu cầu JWT:

| Endpoint | Kiểm soát thay thế |
|---|---|
| `GET /api/v1/chat/widget-config/:chatbotId` | Domain allowlist theo `Origin`/`Referer`; chỉ trả cấu hình giao diện, không trả dữ liệu nội bộ |
| `POST /api/v1/chat/stream` | Domain allowlist + `chatbotId` phải tồn tại và `status = active`; `sessionId` do client tự sinh |

Rủi ro đã biết: kẻ tấn công biết `chatbotId` và giả mạo header `Origin` (gọi trực tiếp, không qua trình duyệt) có thể chat và tiêu tốn token của workspace. Chưa có rate limit hay ký request.

### 5.4. Domain allowlist

```
requestHost = hostname của Origin (ưu tiên) hoặc Referer
allowlist rỗng                      → cho phép
không có Origin/Referer             → 403
NODE_ENV !== 'production' && host ∈ {localhost, 127.0.0.1} → cho phép
host === domain || host.endsWith('.' + domain)            → cho phép
còn lại                                                    → 403
```

### 5.5. CORS

- `CORS_ORIGIN` (mặc định `http://localhost:3000,http://localhost:5174`), so khớp tuyệt đối, `credentials: true`.
- Khi `NODE_ENV !== 'production'`, mọi origin được chấp nhận để tiện phát triển.
- Route SSE tự set `Access-Control-Allow-Origin` vì `reply.hijack()` bỏ qua pipeline của Fastify/CORS.

### 5.6. Bí mật và dữ liệu nhạy cảm

| Bí mật | Nơi lưu | Ghi chú |
|---|---|---|
| `JWT_SECRET` | Biến môi trường | Phải đổi trước production |
| `GEMINI_API_KEY` | Biến môi trường | Không bao giờ trả về client |
| Mật khẩu người dùng | `users.password_hash` (scrypt) | Không log |
| Token của user | `localStorage` phía dashboard | Không dùng cookie HttpOnly; chấp nhận rủi ro XSS ở mức hiện tại |

---

## 6. Quy ước khi thêm module mới

### 6.1. Cấu trúc file

```
apps/api/src/modules/<tên-module>/
├── <tên-module>.routes.ts   # validate zod + phân quyền + gọi service + trả envelope
└── <tên-module>.service.ts  # truy vấn Drizzle, ném lỗi kèm statusCode
```

Nếu module cần hàm thuần (chia chunk, format, tính toán) thì tách file riêng trong cùng thư mục (ví dụ `chunker.ts`).

### 6.2. Checklist thêm một module

1. Thêm bảng vào `apps/api/src/db/schema.ts` (kèm index và quan hệ `references`).
2. Chạy `pnpm --filter @botflow-ai/api db:push` để áp schema.
3. Tạo `*.service.ts`: hàm nhận `workspaceId` (hoặc `chatbotId` đã kiểm tra) và luôn lọc theo workspace; lỗi nghiệp vụ tạo bằng `new Error('...')` rồi gán `statusCode`.
4. Tạo `*.routes.ts`: `fastify.addHook('preHandler', fastify.authenticate)`, validate bằng `zod.safeParse`, trả `400 {error:'ValidationError', details: parsed.error.flatten()}` khi sai, gọi `fastify.requireWorkspaceRole(...)` trước khi ghi dữ liệu.
5. Đăng ký trong `apps/api/src/server.ts`: `await app.register(<module>Routes, { prefix: '/api/v1/<tên-module>' })`.
6. Trả response theo envelope số nhiều/số ít của tài nguyên (`{items}` / `{item}`), không bọc thêm `data`.
7. Nếu module cần xử lý nền: tạo queue riêng theo mẫu `rag.service.ts` (đặt tên queue, `defaultJobOptions` có `attempts`/`backoff`, worker đăng ký trong `startRagWorker` hoặc hàm `start<X>Worker` được gọi từ `server.ts`).
8. Cập nhật `docs/API.md` và `docs/DATABASE.md` cùng lúc với code.

### 6.3. Quy ước code

| Chủ đề | Quy ước |
|---|---|
| Module system | ESM (`"type": "module"`); import nội bộ **phải** có đuôi `.js` (ví dụ `./auth.service.js`) |
| TypeScript | `strict: true`, target ES2022, `moduleResolution: Bundler` |
| Logging | Dùng `fastify.log` / `app.log` ở route; `console.warn`/`console.error` chỉ dùng trong worker và script |
| Lỗi | Ném `Error` có `statusCode`; error handler toàn cục chuyển thành envelope. Không `reply.send` lỗi trong service |
| Validation | zod tại route; không validate lại trong service |
| Transaction | Dùng `db.transaction(async (tx) => ...)` khi ghi nhiều bảng |
| SQL thô | Chỉ dùng `sql` tagged template của Drizzle khi cần toán tử pgvector (`<=>`) hoặc DDL |
| Đặt tên DB | Bảng/cột `snake_case`; field TypeScript `camelCase` (Drizzle map qua tham số đầu tiên) |
| Timestamp | `timestamp({ withTimezone: true })`, mặc định `defaultNow()` |
| Frontend | Component hàm, không thư viện state ngoài Context; gọi API qua `apiFetch` để tự gắn token/workspace |
| CSS | Ưu tiên class tiện ích Tailwind; class `botflow-*` chỉ dùng cho layout đặc thù trong `design-system.css` |

---

## 7. Các điểm cần cải thiện đã biết

| # | Vấn đề | Ảnh hưởng | Hướng xử lý |
|---|---|---|---|
| 1 | `document_chunks.embedding` khai báo `text` trong Drizzle, chỉ thành `vector(768)` nhờ `ALTER` lúc runtime | Nếu `ALTER` thất bại (thiếu extension/quyền), worker chỉ `console.warn` rồi tiếp tục; dữ liệu ghi vào sẽ là text và tìm kiếm lỗi | Khai báo `customType` vector trong schema, hoặc đưa DDL vào migration/script khởi tạo có kiểm tra |
| 2 | Không có index vector (HNSW/IVFFlat) | `ORDER BY embedding <=> ...` quét toàn bộ chunk của chatbot; chậm khi dữ liệu lớn | `CREATE INDEX ... USING hnsw (embedding vector_cosine_ops)` |
| 3 | Worker chạy trong tiến trình API | Scale API nhân bản worker, khó tách tài nguyên | Tách `apps/api/src/worker.ts` và service riêng |
| 4 | Không có migration có version (`drizzle/meta/_journal.json` rỗng) | Không rollback được, không tái lập môi trường chính xác | Chuyển sang `drizzle-kit generate` + `migrate` |
| 5 | `documents.raw_text` lưu trùng toàn bộ nội dung | Tốn dung lượng gấp đôi | Bỏ cột hoặc chỉ lưu khi cần tái xử lý |
| 6 | `usage_logs.conversation_id` không có FK | Có thể trỏ tới hội thoại đã xoá | Thêm FK `on delete set null` |
| 7 | `monthly_token_limit` và `plan` chưa được enforce | Không kiểm soát chi phí | Thêm kiểm tra trước khi gọi Gemini, trả 402/429 |
| 8 | Không có rate limit cho endpoint công khai | Lạm dụng `/chat/stream` để đốt token | Thêm `@fastify/rate-limit` + hạn mức theo chatbot/IP |
| 9 | Không có API đổi `chatbots.status` | `status` chỉ đổi được bằng SQL; `widget-config` không kiểm tra `status` | Thêm `status` vào PATCH và kiểm tra ở widget-config |
| 10 | Embedding gọi tuần tự từng chunk | Nạp tài liệu lớn rất chậm | Batch song song có giới hạn, hoặc dùng `batchEmbedContents` |
| 11 | Token được **ước lượng** bằng `length / 4` | Sai lệch với token thật, ảnh hưởng báo cáo usage | Dùng `usageMetadata` trong response của Gemini |
| 12 | `GEMINI_DEFAULT_MODEL` có trong `.env` nhưng không được đọc | Cấu hình gây hiểu nhầm; model mặc định hardcode | Đọc biến này trong `models.service.ts`/`chat.service.ts` |
| 13 | `packages/` rỗng nhưng `pnpm-workspace.yaml` vẫn khai báo `packages/*`, script `build` gốc gọi `@botflow-ai/shared` | `pnpm build` thất bại | Xoá khai báo và script tham chiếu |
| 14 | Comment `temperature` trong schema ghi "0–100 → chia 100" nhưng code dùng 0–2 trực tiếp | Tài liệu sai lệch, dễ gây bug khi sửa | Sửa comment hoặc chuẩn hoá lại thang giá trị |
| 15 | Không có test tự động, không có CI | Thay đổi dễ gây hồi quy | Thêm test cho `chunker`, route auth, và luồng ingest |
| 16 | `GET /health` không kiểm tra DB/Redis | Health check báo ok dù phụ thuộc đã chết | Thêm `SELECT 1` và ping Redis |
| 17 | Danh sách không phân trang | Tải toàn bộ bản ghi | Thêm `limit`/`offset` + tổng số bản ghi |
| 18 | Dashboard không có form tạo workspace dù API hỗ trợ | Người dùng chỉ có workspace tạo lúc đăng ký | Bổ sung UI gọi `POST /workspaces` |
