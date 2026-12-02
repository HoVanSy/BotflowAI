# DATABASE — Thiết kế cơ sở dữ liệu BotFlow AI

| Mục | Giá trị |
|---|---|
| Phiên bản tài liệu | 2.0 |
| Hệ quản trị | PostgreSQL 16 + extension `pgvector` (image `pgvector/pgvector:pg16`) |
| ORM | Drizzle ORM 0.38 (`drizzle-orm/node-postgres`) |
| Nguồn sự thật | `apps/api/src/db/schema.ts` |
| Migration | Có migration có version trong `apps/api/drizzle`; schema dev vẫn hỗ trợ `drizzle-kit push` |
| Số bảng | 12 (gồm bảng danh mục `ai_models`) |
| Số enum | 6 |

---

## 1. ERD

```
                    ┌──────────────┐
                    │  ai_models   │  (bảng danh mục, không có FK)
                    │  id (varchar)│
                    └──────────────┘

┌───────────┐         ┌───────────────────┐
│   users   │◀───────┤ workspace_members │
│ id (uuid) │  1   n  │ workspace_id  PK  │
└───────────┘         │ user_id       PK  │
      ▲               │ role              │
      │               └─────────┬─────────┘
      │                         │ n
      │                         │ 1
      │               ┌─────────▼─────────┐
      │               │    workspaces     │
      │               │ id (uuid)         │
      │               │ slug UNIQUE       │
      │               │ plan              │
      │               │ monthly_token_limit│
      │               └────┬─────────┬────┘
      │                    │ 1       │ 1
      │                    │         │
      │                    │ n       │ n
      │        ┌───────────▼──┐   ┌──▼───────────┐
      │        │   chatbots   │   │  usage_logs  │
      │        │ id (uuid)    │   │ id (uuid)    │
      │        │ workspace_id │   │ workspace_id │
      │        │ model_name   │   │ chatbot_id   │ (nullable, set null)
      │        │ temperature  │   │ conversation_id (KHÔNG FK)
      │        │ max_tokens   │   │ tokens_used  │
      │        │ status       │   └──────────────┘
      │        └──┬────┬────┬─┘
      │           │    │    │
      │      1    │    │    │ 1
      │    ┌──────▼─┐  │    └───────────────┐
      │    │chatbot_│  │ 1                  │ 1
      │    │domains │  │                    │
      │    └────────┘  │                    │
      │                │ n                  │ n
      │    ┌───────────▼──────┐   ┌─────────▼─────────┐
      │    │ knowledge_bases  │   │   conversations   │
      │    │ id (uuid)        │   │ id (uuid)         │
      │    │ chatbot_id       │   │ chatbot_id        │
      │    │ status           │   │ visitor_id        │
      │    └────────┬─────────┘   │ metadata          │
      │             │ 1           │ ended_at          │
      │             │             └─────────┬─────────┘
      │             │ n                     │ 1
      │    ┌────────▼─────────┐             │ n
      │    │    documents     │   ┌─────────▼─────────┐
      │    │ id (uuid)        │   │     messages      │
      │    │ knowledge_base_id│   │ id (uuid)         │
      │    │ status           │   │ conversation_id   │
      │    │ raw_text         │   │ role              │
      │    └────────┬─────────┘   │ content           │
      │             │ 1           │ tokens_used       │
      │             │             └───────────────────┘
      │             │ n
      │    ┌────────▼──────────────────┐
      └───▶│     document_chunks       │  chatbot_id cũng FK → chatbots
           │ id (uuid)                 │  (denormalize để tìm kiếm nhanh)
           │ document_id               │
           │ chatbot_id                │
           │ chunk_index               │
           │ content                   │
           │ embedding text → vector(768)│
           └───────────────────────────┘
```

Quan hệ chính:

| Từ | Tới | Kiểu | Hành vi xoá |
|---|---|---|---|
| `workspace_members.workspace_id` | `workspaces.id` | n–1 | CASCADE |
| `workspace_members.user_id` | `users.id` | n–1 | CASCADE |
| `chatbots.workspace_id` | `workspaces.id` | n–1 | CASCADE |
| `chatbot_domains.chatbot_id` | `chatbots.id` | n–1 | CASCADE |
| `knowledge_bases.chatbot_id` | `chatbots.id` | n–1 | CASCADE |
| `documents.knowledge_base_id` | `knowledge_bases.id` | n–1 | CASCADE |
| `document_chunks.document_id` | `documents.id` | n–1 | CASCADE |
| `document_chunks.chatbot_id` | `chatbots.id` | n–1 | CASCADE |
| `conversations.chatbot_id` | `chatbots.id` | n–1 | CASCADE |
| `messages.conversation_id` | `conversations.id` | n–1 | CASCADE |
| `usage_logs.workspace_id` | `workspaces.id` | n–1 | CASCADE |
| `usage_logs.chatbot_id` | `chatbots.id` | n–1 | SET NULL |
| `usage_logs.conversation_id` | — | — | **Không có FK** |

Xoá một chatbot sẽ cascade tới domain, knowledge base, document, chunk, conversation, message và set `usage_logs.chatbot_id = NULL`.

---

## 2. Enum

| Enum | Giá trị | Dùng ở |
|---|---|---|
| `plan` | `free`, `basic`, `standard`, `edition`, `premium` (giữ các giá trị cũ `pro`, `enterprise`) | `workspaces.plan` (mặc định `free`) |
| `workspace_member_role` | `owner`, `admin`, `member` | `workspace_members.role` (mặc định `member`) |
| `chatbot_status` | `active`, `inactive`, `training` | `chatbots.status` (mặc định `active`) |
| `knowledge_base_status` | `pending`, `processing`, `ready`, `error` | `knowledge_bases.status` (mặc định `pending`) |
| `document_status` | `pending`, `processing`, `ready`, `error` | `documents.status` (mặc định `pending`) |
| `message_role` | `user`, `assistant`, `system` | `messages.role` |

---

## 3. Chi tiết bảng

### 3.1. `users`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `email` | `varchar(255)` | NOT NULL | — | UNIQUE; service chuẩn hoá lowercase + trim |
| `password_hash` | `varchar(255)` | NOT NULL | — | Định dạng `salt:scryptHex` |
| `full_name` | `varchar(255)` | NOT NULL | — | |
| `avatar_url` | `varchar(500)` | NULL | — | Chưa có API ghi |
| `email_verified_at` | `timestamptz` | NULL | — | Chưa có luồng xác thực email |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Không tự cập nhật khi sửa |

### 3.2. `workspaces`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `name` | `varchar(255)` | NOT NULL | — | |
| `slug` | `varchar(100)` | NOT NULL | — | UNIQUE; sinh từ tên + 6 hex ngẫu nhiên |
| `plan` | `plan` | NOT NULL | `'free'` | Chưa enforce |
| `monthly_token_limit` | `integer` | NOT NULL | `100000` | Chưa enforce |
| `settings` | `jsonb` | NULL | — | Chưa được code ghi/đọc |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | |

### 3.3. `workspace_members`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `workspace_id` | `uuid` | NOT NULL | — | FK → `workspaces.id`, CASCADE |
| `user_id` | `uuid` | NOT NULL | — | FK → `users.id`, CASCADE |
| `role` | `workspace_member_role` | NOT NULL | `'member'` | Thực tế chỉ có `owner` được tạo qua API |
| `joined_at` | `timestamptz` | NOT NULL | `now()` | |

Không có cột `id` riêng; khoá chính là cặp `(workspace_id, user_id)` được khai báo bằng `uniqueIndex('workspace_members_pk')`.

### 3.4. `chatbots`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `workspace_id` | `uuid` | NOT NULL | — | FK → `workspaces.id`, CASCADE |
| `name` | `varchar(255)` | NOT NULL | — | |
| `description` | `text` | NULL | — | |
| `system_prompt` | `text` | NOT NULL | `'You are a helpful assistant.'` | Giá trị mặc định của DB gần như không dùng vì service luôn truyền prompt tiếng Việt |
| `model_name` | `varchar(100)` | NOT NULL | `'gpt-4o-mini'` | Mặc định DB là tên model cũ; service luôn ghi `gemini-4-hydrogen` nếu client không truyền |
| `temperature` | `real` | NOT NULL | `0.3` | Nhận 0–2 qua API; comment trong schema nói "0–100 chia 100" là **không còn đúng** |
| `max_tokens` | `integer` | NOT NULL | `1024` | API cho phép 64–8192 |
| `status` | `chatbot_status` | NOT NULL | `'active'` | Được kiểm tra ở `/chat/stream`; không có API đổi giá trị |
| `widget_config` | `jsonb` | NULL | — | Service ghi `{}` khi tạo; PATCH merge từng khoá |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Service tự set khi PATCH |

### 3.5. `chatbot_domains`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `chatbot_id` | `uuid` | NOT NULL | — | FK → `chatbots.id`, CASCADE |
| `domain` | `varchar(253)` | NOT NULL | — | Hostname đã chuẩn hoá (không protocol/path/port) |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |

### 3.6. `knowledge_bases`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `chatbot_id` | `uuid` | NOT NULL | — | FK → `chatbots.id`, CASCADE |
| `name` | `varchar(255)` | NOT NULL | — | |
| `status` | `knowledge_base_status` | NOT NULL | `'pending'` | Service tạo với `'ready'` ngay, không có luồng chuyển trạng thái |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Không được cập nhật |

Không có cột `description` dù API nhận trường này (bị bỏ qua khi ghi).

### 3.7. `documents`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `knowledge_base_id` | `uuid` | NOT NULL | — | FK → `knowledge_bases.id`, CASCADE |
| `name` | `varchar(255)` | NOT NULL | — | Lấy từ `filename` của request |
| `mime_type` | `varchar(100)` | NULL | — | Chưa được ghi bởi code hiện tại |
| `size_bytes` | `integer` | NULL | — | Chưa được ghi bởi code hiện tại |
| `status` | `document_status` | NOT NULL | `'pending'` | Worker chuyển `processing` → `ready`/`error` |
| `raw_text` | `text` | NULL | — | Lưu **toàn bộ** nội dung đã gửi, trùng với nội dung các chunk |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |
| `updated_at` | `timestamptz` | NOT NULL | `now()` | Worker cập nhật mỗi lần đổi trạng thái |

### 3.8. `document_chunks`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `document_id` | `uuid` | NOT NULL | — | FK → `documents.id`, CASCADE |
| `chatbot_id` | `uuid` | NOT NULL | — | FK → `chatbots.id`, CASCADE; denormalize để lọc nhanh |
| `chunk_index` | `integer` | NOT NULL | — | Đánh số từ 0 trong phạm vi một document |
| `content` | `text` | NOT NULL | — | Nội dung chunk (≈ 800 ký tự, overlap 120) |
| `embedding` | `text` (Drizzle) → `vector(768)` (DB thực tế) | NULL | — | Xem ghi chú kỹ thuật bên dưới |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |

### 3.9. `conversations`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `chatbot_id` | `uuid` | NOT NULL | — | FK → `chatbots.id`, CASCADE |
| `visitor_id` | `varchar(255)` | NOT NULL | — | Chính là `sessionId` client gửi lên |
| `metadata` | `jsonb` | NULL | — | Chưa được ghi |
| `started_at` | `timestamptz` | NOT NULL | `now()` | |
| `ended_at` | `timestamptz` | NULL | — | Chưa có luồng đóng hội thoại |

### 3.10. `messages`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `conversation_id` | `uuid` | NOT NULL | — | FK → `conversations.id`, CASCADE |
| `role` | `message_role` | NOT NULL | — | Thực tế chỉ ghi `user` và `assistant` |
| `content` | `text` | NOT NULL | — | |
| `tokens_used` | `integer` | NOT NULL | `0` | Token **ước lượng** (`length / 4`) |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |

### 3.11. `usage_logs`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | PK |
| `workspace_id` | `uuid` | NOT NULL | — | FK → `workspaces.id`, CASCADE |
| `chatbot_id` | `uuid` | NULL | — | FK → `chatbots.id`, SET NULL |
| `conversation_id` | `uuid` | NULL | — | **Không có FK**, có thể trỏ tới hội thoại đã xoá |
| `tokens_used` | `integer` | NOT NULL | — | Tổng token ước lượng của lượt chat hoặc của lô embedding |
| `model` | `varchar(100)` | NULL | — | `gemini-4-hydrogen` hoặc `gemini-embedding-001` |
| `created_at` | `timestamptz` | NOT NULL | `now()` | |

### 3.12. `ai_models`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `varchar(100)` | NOT NULL | — | PK, chính là tên model gửi cho Gemini |
| `display_name` | `varchar(120)` | NOT NULL | — | |
| `is_active` | `boolean` | NOT NULL | `true` | `GET /models` chỉ trả bản ghi `true` |

Bảng này được tạo bởi script `db:setup:models` (`apps/api/src/db/seed-models.ts`) bằng `CREATE TABLE IF NOT EXISTS`, sau đó upsert một bản ghi `gemini-4-hydrogen`. Script cũng chạy được khi `drizzle-kit push` chưa tạo bảng.

---

## 4. Index hiện có

| Bảng | Index | Cột | Loại |
|---|---|---|---|
| `users` | `users_email_unique` (do `.unique()`) | `email` | UNIQUE |
| `workspaces` | `workspaces_slug_unique` (do `.unique()`) | `slug` | UNIQUE |
| `workspace_members` | `workspace_members_pk` | `(workspace_id, user_id)` | UNIQUE |
| `workspace_members` | `idx_workspace_members_workspace` | `workspace_id` | BTREE |
| `workspace_members` | `idx_workspace_members_user` | `user_id` | BTREE |
| `chatbots` | `idx_chatbots_workspace` | `workspace_id` | BTREE |
| `chatbot_domains` | `idx_chatbot_domains_chatbot` | `chatbot_id` | BTREE |
| `chatbot_domains` | `idx_chatbot_domains_unique` | `(chatbot_id, domain)` | UNIQUE |
| `knowledge_bases` | `idx_knowledge_bases_chatbot` | `chatbot_id` | BTREE |
| `documents` | `idx_documents_kb` | `knowledge_base_id` | BTREE |
| `document_chunks` | `idx_document_chunks_document` | `document_id` | BTREE |
| `document_chunks` | `idx_document_chunks_chatbot` | `chatbot_id` | BTREE |
| `conversations` | `idx_conversations_chatbot` | `chatbot_id` | BTREE |
| `conversations` | `idx_conversations_visitor` | `visitor_id` | BTREE |
| `messages` | `idx_messages_conversation` | `(conversation_id, created_at)` | BTREE |
| `usage_logs` | `idx_usage_logs_workspace` | `(workspace_id, created_at)` | BTREE |
| `ai_models` | `ai_models_pkey` | `id` | PRIMARY KEY |

**Không có index vector** (HNSW hay IVFFlat) trên `document_chunks.embedding`. Truy vấn tìm kiếm hiện quét tuần tự trên tất cả chunk của chatbot rồi sắp xếp theo khoảng cách cosine.

---

## 5. Ghi chú kỹ thuật quan trọng

1. **`document_chunks.embedding` khai báo `text` nhưng thực tế là `vector(768)`.**
   Drizzle chưa có kiểu cột vector first-class trong cấu hình hiện tại, nên schema khai báo `text('embedding')` để Drizzle theo dõi cột. Khi API khởi động, `startRagWorker()` trong `apps/api/src/modules/knowledge/rag.service.ts` chạy:

   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ALTER TABLE document_chunks ALTER COLUMN embedding TYPE vector(768) USING embedding::vector;
   ```

   Lệnh này nằm trong `try/catch` và chỉ ghi `console.warn` nếu lỗi — nghĩa là API vẫn chạy nhưng embedding sẽ được ghi dưới dạng text và tìm kiếm (`::vector` cast) sẽ hỏng. Cần đảm bảo PostgreSQL có extension `pgvector` (image trong compose đã có sẵn) và user có quyền `ALTER TABLE`.

2. **Enum `plan` có giá trị cũ.** Migration `0002_sync-plan-enum` bổ sung các gói hiện tại và giữ `pro`, `enterprise` để không làm mất dữ liệu workspace cũ.

3. **`documents.raw_text` lưu trùng nội dung đã chunk.** Cùng một nội dung nằm trong `raw_text` và trong các dòng `document_chunks.content`, làm tăng dung lượng đáng kể.

4. **`usage_logs.conversation_id` không có FK.** Khi hội thoại bị xoá (cascade theo chatbot), log vẫn còn và giữ UUID không còn tồn tại.

5. **Giới hạn gói dịch vụ được enforce theo token và số chatbot.** Chat, truy vấn embedding và nạp tài liệu kiểm tra `monthly_token_limit`; tạo chatbot kiểm tra giới hạn theo `plan`. Số tin nhắn trong cấu hình gói là ước tính tham khảo, không phải hạn mức riêng.

6. **`chatbots.status` được kiểm tra nhưng không đổi được qua API.** `streamRagReply` trả lỗi `Chatbot is not active` khi `status !== 'active'`; tuy nhiên schema PATCH của route không có trường `status`, và `GET /chat/widget-config` không kiểm tra `status`.

7. **Token là ước lượng.** `estimateTokens` dùng `Math.ceil(length / 4)`, không dùng `usageMetadata` từ Gemini, nên `messages.tokens_used` và `usage_logs.tokens_used` chỉ mang tính tương đối.

8. **`documents.mime_type` và `documents.size_bytes` chưa bao giờ được ghi** — API nạp text không nhận hai thông tin này.

9. **`conversations.metadata`, `conversations.ended_at`, `users.avatar_url`, `users.email_verified_at`, `workspaces.settings`** đều tồn tại nhưng chưa có luồng nghiệp vụ sử dụng.

10. **`knowledge_bases.status` luôn là `ready`** ngay sau khi tạo; trạng thái `pending`/`processing`/`error` không được dùng cho bảng này (chỉ `documents.status` phản ánh tiến độ nạp).

11. **`chatbots.model_name` có default `'gpt-4o-mini'` trong DDL** — di sản của phiên bản dùng OpenAI. Mọi bản ghi tạo qua API đều nhận `gemini-4-hydrogen` vì service luôn truyền giá trị.

12. **`chatbots.temperature` là `real`** và nhận trực tiếp 0–2 từ API rồi truyền cho Gemini. Comment trong `schema.ts` ("stored as 0–100 → divide by 100") không còn phản ánh hành vi thực tế.

---

## 6. Làm việc với schema

### 6.1. Áp schema vào database

```bash
# Bắt buộc: PostgreSQL đang chạy và có extension pgvector
docker compose -f infrastructure/docker/docker-compose.yml up -d postgres

pnpm --filter @botflow-ai/api db:push
```

`db:push` chạy `drizzle-kit push` với cấu hình `apps/api/drizzle.config.ts` (schema `./src/db/schema.ts`, dialect `postgresql`, `dbCredentials.url` lấy từ `DATABASE_URL`). Lệnh này **so sánh trực tiếp** schema TypeScript với DB và áp thay đổi, có thể sinh câu lệnh phá huỷ dữ liệu (drop/alter) mà không hỏi lại trong chế độ không tương tác. Không dùng cho production có dữ liệu thật.

### 6.2. Seed model mặc định

```bash
pnpm --filter @botflow-ai/api db:setup:models
```

Tạo bảng `ai_models` nếu chưa có và upsert `gemini-4-hydrogen` (`displayName = id`, `is_active = true`). Script cũng đổi chatbot đang lưu `gemini-2.5-flash` sang `gemini-4-hydrogen` và vô hiệu hóa model cũ trong `ai_models`. Chạy lệnh này sau khi cập nhật ứng dụng để di chuyển dữ liệu hiện có.

### 6.3. Duyệt dữ liệu

```bash
pnpm --filter @botflow-ai/api db:studio
```

Mở Drizzle Studio theo cùng cấu hình kết nối.

### 6.4. Thêm một cột/bảng mới

1. Sửa `apps/api/src/db/schema.ts` (thêm cột/bảng/index, giữ `snake_case` cho tên DB).
2. Chạy `pnpm --filter @botflow-ai/api db:push` ở môi trường dev.
3. Nếu là cột kiểu vector: khai báo tạm `text`, rồi bổ sung `ALTER TABLE ... TYPE vector(<n>)` vào script khởi tạo (hoặc chạy tay) — theo đúng cách `embedding` đang làm.
4. Cập nhật tài liệu này và `docs/API.md` nếu cột xuất hiện trong response.

### 6.5. Migration có version

Các migration có version nằm trong `apps/api/drizzle`. Với database có lịch sử migration tương ứng:

```bash
# sinh migration từ schema hiện tại
pnpm --filter @botflow-ai/api exec drizzle-kit generate

# áp migration
pnpm --filter @botflow-ai/api exec drizzle-kit migrate
```

Database dev được khởi tạo bằng `db:push` có thể cập nhật schema bằng:

```bash
pnpm --filter @botflow-ai/api db:push
```

Sau khi chuyển, phải giữ lại bước `CREATE EXTENSION IF NOT EXISTS vector` và `ALTER ... TYPE vector(768)` (đưa vào migration SQL) để môi trường mới tái lập được đúng kiểu cột.

### 6.6. Kiểm tra nhanh sau khi dựng DB

```sql
-- đủ 12 bảng?
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' ORDER BY table_name;

-- extension đã bật?
SELECT extname FROM pg_extension WHERE extname = 'vector';

-- kiểu cột embedding thực tế?
SELECT data_type, udt_name
FROM information_schema.columns
WHERE table_name = 'document_chunks' AND column_name = 'embedding';
-- kỳ vọng: udt_name = 'vector'
```

Nếu `udt_name` vẫn là `text`, gọi một lần endpoint bất kỳ để tiến trình API chạy `startRagWorker()` (việc `ALTER` diễn ra khi khởi động), hoặc chạy tay hai câu SQL ở mục 5.1.
