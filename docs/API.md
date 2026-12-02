# API — Tài liệu tham chiếu BotFlow AI

| Mục | Giá trị |
|---|---|
| Phiên bản tài liệu | 2.0 |
| Base URL (dev) | `http://localhost:3001` |
| Prefix nghiệp vụ | `/api/v1` |
| Định dạng | JSON UTF-8; riêng chat dùng `text/event-stream` |
| Xác thực | `Authorization: Bearer <accessToken>` (JWT HS256) |
| Nguồn sự thật | `apps/api/src/server.ts` và `apps/api/src/modules/**/*.routes.ts` |

---

## 1. Bảng tổng hợp endpoint

| # | Method | Path | Auth | Role yêu cầu | Thành công |
|---|---|---|---|---|---|
| 1 | POST | `/api/v1/auth/register` | Không | — | 201 |
| 2 | POST | `/api/v1/auth/login` | Không | — | 200 |
| 3 | GET | `/api/v1/auth/me` | JWT | — | 200 |
| 4 | GET | `/api/v1/workspaces` | JWT | — | 200 |
| 5 | POST | `/api/v1/workspaces` | JWT | — | 201 |
| 6 | GET | `/api/v1/models` | JWT | — | 200 |
| 7 | GET | `/api/v1/chatbots` | JWT | `member`+ | 200 |
| 8 | POST | `/api/v1/chatbots` | JWT | `owner`/`admin` | 201 |
| 9 | GET | `/api/v1/chatbots/:chatbotId` | JWT | `member`+ | 200 |
| 10 | PATCH | `/api/v1/chatbots/:chatbotId` | JWT | `owner`/`admin` | 200 |
| 11 | DELETE | `/api/v1/chatbots/:chatbotId` | JWT | `owner`/`admin` | 200 |
| 12 | GET | `/api/v1/chatbots/:chatbotId/domains` | JWT | `member`+ | 200 |
| 13 | POST | `/api/v1/chatbots/:chatbotId/domains` | JWT | `owner`/`admin` | 201 |
| 14 | DELETE | `/api/v1/chatbots/:chatbotId/domains/:domainId` | JWT | `owner`/`admin` | 200 |
| 15 | GET | `/api/v1/knowledge/bases` | JWT | `member`+ | 200 |
| 16 | POST | `/api/v1/knowledge/bases` | JWT | `owner`/`admin`/`editor` | 201 |
| 17 | POST | `/api/v1/knowledge/documents/text` | JWT | `owner`/`admin`/`editor` | 202 |
| 18 | GET | `/api/v1/knowledge/documents` | JWT | `member`+ | 200 |
| 19 | POST | `/api/v1/knowledge/search` | JWT | `member`+ | 200 |
| 20 | GET | `/api/v1/chat/widget-config/:chatbotId` | Không | — (domain allowlist) | 200, 403 |
| 21 | POST | `/api/v1/chat/stream` | Không | — (domain allowlist) | 200 (SSE), 403, 429 |
| 22 | GET | `/health` | Không | — | 200 |
| 23 | POST | `/api/v1/knowledge/documents/url` | JWT | `owner`/`admin`/`editor` | 202 |
| 24 | GET | `/api/v1/chatbots/:chatbotId/api-keys` | JWT | `owner`/`admin` | 200 |
| 25 | POST | `/api/v1/chatbots/:chatbotId/api-keys` | JWT | `owner`/`admin`, Edition/Premium | 201 |
| 26 | DELETE | `/api/v1/chatbots/:chatbotId/api-keys/:apiKeyId` | JWT | `owner`/`admin` | 200 |
| 27 | POST | `/api/v1/client/chat` | API key | — | 200, 401, 429 |

`member`+ nghĩa là cả ba role `owner`, `admin`, `member` đều được.

Trong production, mọi endpoint công khai của widget yêu cầu `Origin` hoặc `Referer` khớp domain đã khai báo cho chatbot; chatbot chưa có domain sẽ bị từ chối. `/chat/stream` và `/chat/visitor-message` dùng chung giới hạn 15 request/phút/IP và trả `429` khi vượt ngưỡng.

### 1.1. Cách xác định workspace

Các endpoint có cột "Role yêu cầu" cần biết workspace của request. Thứ tự ưu tiên:

1. Query `?workspaceId=<uuid>`
2. Header `x-workspace-id: <uuid>`
3. Workspace đầu tiên của user (theo kết quả `GET /workspaces`)

Nếu user không thuộc workspace nào, API trả `400` với `message: "No workspace found for current user"`.

### 1.2. Header chung

| Header | Bắt buộc | Mô tả |
|---|---|---|
| `Authorization` | Với endpoint JWT | `Bearer <accessToken>` |
| `x-workspace-id` | Không | Chọn workspace khi request không có query `workspaceId` |
| `Content-Type` | Khi có body | `application/json` |
| `Origin` / `Referer` | Với endpoint widget công khai trong production | Hostname phải khớp domain allowlist của chatbot; production không cho phép allowlist rỗng |

---

## 2. Quy ước lỗi

### 2.1. Lỗi validate

Mọi route validate body/query/params bằng zod và trả HTTP **400**:

```json
{
  "error": "ValidationError",
  "details": {
    "formErrors": [],
    "fieldErrors": {
      "email": ["Invalid email"],
      "password": ["String must contain at least 8 character(s)"]
    }
  }
}
```

`details` là kết quả `zodError.flatten()`. Một số route có nhiều nguồn tham số (params + query, hoặc PATCH) trả **không kèm** `details`:

```json
{ "error": "ValidationError" }
```

Các route thuộc nhóm này: `PATCH /chatbots/:chatbotId`, `DELETE /chatbots/:chatbotId`, `GET|POST|DELETE .../domains`, `GET /chat/widget-config/:chatbotId`.

### 2.2. Lỗi nghiệp vụ

Service ném `Error` có `statusCode`; error handler toàn cục chuyển thành:

```json
{ "error": "<tên lỗi>", "message": "<mô tả>" }
```

`error` là `error.name`. Vì service dùng `new Error(...)`, giá trị thực tế thường là `"Error"`.

| Status | Khi nào | Ví dụ `message` |
|---|---|---|
| 400 | Thiếu workspace, domain không hợp lệ | `No workspace found for current user`, `Invalid domain format` |
| 401 | Thiếu/sai/hết hạn token | `Invalid or expired token` |
| 401 | Sai thông tin đăng nhập | `Invalid email or password` |
| 403 | Không phải thành viên workspace | `Forbidden: You are not a member of this workspace` |
| 403 | Thiếu role | `Forbidden: Insufficient workspace permissions` |
| 403 | Domain bị chặn | `Domain "evil.com" is not allowed for this chatbot` |
| 403 | Chatbot không active | `Chatbot is not active` |
| 404 | Không tìm thấy tài nguyên trong workspace | `Chatbot not found in this workspace` |
| 404 | Không có user theo token | `User not found` |
| 409 | Email đã tồn tại | `Email already registered` |
| 500 | Lỗi không xác định | `Something went wrong` |

Lỗi 500 luôn trả message chung `Something went wrong`; chi tiết chỉ nằm trong log server.

### 2.3. Cảnh báo thực tế

- Header `x-workspace-id` **không phải UUID hợp lệ** gây `ZodError` không có `statusCode`, nên rơi vào nhánh 500 (`Something went wrong`). Luôn gửi UUID đúng.
- Với `POST /api/v1/chat/stream`, sau khi stream bắt đầu, mọi lỗi đều trả HTTP 200 + `event: error` (không phải mã 4xx/5xx).

---

## 3. Chi tiết endpoint

### 3.1. `POST /api/v1/auth/register`

Tạo user, workspace mặc định và membership `owner` trong một transaction.

Request:

```json
{
  "email": "an@acme.vn",
  "password": "matkhau123",
  "fullName": "Nguyễn Văn An",
  "workspaceName": "Acme Việt Nam"
}
```

| Trường | Kiểu | Bắt buộc | Ràng buộc |
|---|---|---|---|
| `email` | string | Có | Định dạng email; được chuẩn hoá lowercase |
| `password` | string | Có | Tối thiểu 8 ký tự |
| `fullName` | string | Có | 1–255 ký tự |
| `workspaceName` | string | Không | 1–255 ký tự; mặc định `"<fullName>'s Workspace"` |

Response `201`:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "6f1b6a3e-0d5c-4f4e-9c2a-1f0a2b3c4d5e",
    "email": "an@acme.vn",
    "fullName": "Nguyễn Văn An",
    "createdAt": "2026-01-15T08:30:00.000Z"
  },
  "defaultWorkspace": {
    "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
    "name": "Acme Việt Nam",
    "slug": "acme-viet-nam-3f9a1c",
    "plan": "free",
    "monthlyTokenLimit": 100000,
    "settings": null,
    "createdAt": "2026-01-15T08:30:00.000Z",
    "updatedAt": "2026-01-15T08:30:00.000Z"
  }
}
```

Lỗi: `400` (validate), `409` (`Email already registered`).

### 3.2. `POST /api/v1/auth/login`

Request:

```json
{ "email": "an@acme.vn", "password": "matkhau123" }
```

Response `200`:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "6f1b6a3e-0d5c-4f4e-9c2a-1f0a2b3c4d5e",
    "email": "an@acme.vn",
    "fullName": "Nguyễn Văn An",
    "avatarUrl": null
  }
}
```

Lỗi: `400`, `401` (`Invalid email or password`).

### 3.3. `GET /api/v1/auth/me`

Response `200`:

```json
{
  "user": {
    "id": "6f1b6a3e-0d5c-4f4e-9c2a-1f0a2b3c4d5e",
    "email": "an@acme.vn",
    "fullName": "Nguyễn Văn An",
    "avatarUrl": null,
    "createdAt": "2026-01-15T08:30:00.000Z"
  }
}
```

Lỗi: `401`, `404` (`User not found`).

### 3.4. `GET /api/v1/workspaces`

Response `200`:

```json
{
  "workspaces": [
    {
      "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
      "name": "Acme Việt Nam",
      "slug": "acme-viet-nam-3f9a1c",
      "plan": "free",
      "monthlyTokenLimit": 100000,
      "role": "owner",
      "createdAt": "2026-01-15T08:30:00.000Z"
    }
  ]
}
```

Không phân trang; trả toàn bộ workspace của user.

### 3.5. `POST /api/v1/workspaces`

Request:

```json
{ "name": "Chi nhánh Hà Nội" }
```

Response `201`:

```json
{
  "workspace": {
    "id": "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
    "name": "Chi nhánh Hà Nội",
    "slug": "chi-nhanh-ha-noi-8b21de",
    "plan": "free",
    "monthlyTokenLimit": 100000,
    "settings": null,
    "createdAt": "2026-01-15T09:00:00.000Z",
    "updatedAt": "2026-01-15T09:00:00.000Z",
    "role": "owner"
  }
}
```

Người tạo luôn nhận role `owner`. Lỗi: `400` (tên rỗng/quá 255 ký tự).

### 3.6. `GET /api/v1/models`

Response `200`:

```json
{
  "models": [
    { "id": "gemini-4-hydrogen", "displayName": "gemini-4-hydrogen" }
  ]
}
```

Chỉ trả model có `is_active = true`, sắp xếp theo `displayName`. Nếu chưa chạy `db:setup:models`, mảng rỗng.

### 3.7. `GET /api/v1/chatbots`

Query: `workspaceId` (uuid, tuỳ chọn).

Response `200`:

```json
{
  "chatbots": [
    {
      "id": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
      "workspaceId": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
      "name": "Trợ lý bán hàng",
      "description": "Tư vấn sản phẩm",
      "systemPrompt": "Bạn là trợ lý AI hữu ích, trả lời chính xác dựa trên tài liệu được cung cấp.",
      "modelName": "gemini-4-hydrogen",
      "temperature": 0.3,
      "maxTokens": 1024,
      "status": "active",
      "widgetConfig": {},
      "createdAt": "2026-01-15T09:10:00.000Z",
      "updatedAt": "2026-01-15T09:10:00.000Z"
    }
  ]
}
```

Sắp xếp mới nhất trước. Lỗi: `400`, `403`.

### 3.8. `POST /api/v1/chatbots`

Request:

```json
{
  "workspaceId": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  "name": "Trợ lý bán hàng",
  "description": "Tư vấn sản phẩm",
  "systemPrompt": "Bạn là trợ lý bán hàng của Acme.",
  "modelName": "gemini-4-hydrogen",
  "temperature": 0.4,
  "maxTokens": 1024,
  "widgetConfig": {
    "themeColor": "#2563eb",
    "position": "bottom-right",
    "launcherIcon": "chat",
    "welcomeMessage": "Xin chào! Tôi có thể giúp gì cho bạn?",
    "placeholder": "Nhập câu hỏi...",
    "botTitle": "Trợ lý Acme",
    "showBranding": true
  }
}
```

| Trường | Kiểu | Bắt buộc | Ràng buộc / mặc định |
|---|---|---|---|
| `workspaceId` | uuid | Có | — |
| `name` | string | Có | 1–255 |
| `description` | string \| null | Không | ≤ 1000 |
| `systemPrompt` | string | Không | ≤ 10000; mặc định chuỗi tiếng Việt của hệ thống |
| `modelName` | string | Không | ≤ 100; mặc định `gemini-4-hydrogen` |
| `temperature` | number | Không | 0–2; mặc định `0.3` |
| `maxTokens` | integer | Không | 64–8192; mặc định `1024` |
| `widgetConfig.themeColor` | string | Không | ≤ 32 ký tự |
| `widgetConfig.position` | `bottom-right` \| `bottom-left` | Không | — |
| `widgetConfig.launcherIcon` | `chat` \| `bot` \| `headphones` \| `sparkles` | Không | Mặc định `chat` |
| `widgetConfig.welcomeMessage` | string | Không | ≤ 500 |
| `widgetConfig.placeholder` | string | Không | ≤ 200 |
| `widgetConfig.botTitle` | string | Không | ≤ 100 |
| `widgetConfig.showBranding` | boolean | Không | — |

Response `201`: `{ "chatbot": { ...bản ghi đầy đủ... } }` (cùng cấu trúc như phần tử trong `GET /chatbots`).

Lỗi: `400`, `403` (role `member`).

### 3.9. `GET /api/v1/chatbots/:chatbotId`

Query: `workspaceId` (tuỳ chọn).

Response `200`: `{ "chatbot": { ... } }`

Lỗi: `400` (id không phải uuid → `ValidationError`), `403`, `404` (`Chatbot not found in this workspace`).

### 3.10. `PATCH /api/v1/chatbots/:chatbotId`

Chỉ các trường được gửi mới thay đổi. `widgetConfig` được **merge** với cấu hình cũ (không ghi đè toàn bộ), nhờ vậy có thể cập nhật riêng `themeColor`.

Request:

```json
{
  "name": "Trợ lý bán hàng (mới)",
  "temperature": 0.2,
  "widgetConfig": { "themeColor": "#0f766e" }
}
```

Response `200`: `{ "chatbot": { ... } }` với `updatedAt` mới.

Lỗi: `400` (`{ "error": "ValidationError" }`, không kèm `details`), `403`, `404`.

Ghi chú: schema PATCH **không** có trường `status`, nên không thể đổi trạng thái chatbot qua API.

### 3.11. `DELETE /api/v1/chatbots/:chatbotId`

Response `200`:

```json
{ "deleted": true }
```

Xoá cascade toàn bộ domain, knowledge base, document, chunk, conversation, message của chatbot; `usage_logs.chatbot_id` được set `NULL`.

Lỗi: `400`, `403`, `404`.

### 3.12. `GET /api/v1/chatbots/:chatbotId/domains`

Response `200`:

```json
{
  "domains": [
    {
      "id": "d1e2f3a4-b5c6-4d7e-8f90-1a2b3c4d5e6f",
      "chatbotId": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
      "domain": "acme.vn",
      "createdAt": "2026-01-15T09:20:00.000Z"
    }
  ]
}
```

### 3.13. `POST /api/v1/chatbots/:chatbotId/domains`

Request:

```json
{ "domain": "https://www.acme.vn/trang-chu" }
```

Domain được chuẩn hoá về hostname (`www.acme.vn`). Giá trị phải chứa dấu chấm, nếu không trả `400 Invalid domain format`.

Response `201`:

```json
{
  "domain": {
    "id": "d1e2f3a4-b5c6-4d7e-8f90-1a2b3c4d5e6f",
    "chatbotId": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
    "domain": "www.acme.vn",
    "createdAt": "2026-01-15T09:20:00.000Z"
  }
}
```

Nếu domain đã tồn tại cho chatbot, API trả lại bản ghi cũ (vẫn status `201`).

### 3.14. `DELETE /api/v1/chatbots/:chatbotId/domains/:domainId`

Response `200`: `{ "deleted": true }`

Lỗi: `400` (`{ "error": "ValidationError" }`), `403`, `404` (`Domain not found for this chatbot`).

### 3.15. `GET /api/v1/knowledge/bases`

Query: `workspaceId` (tuỳ chọn), `chatbotId` (tuỳ chọn).

Response `200`:

```json
{
  "knowledgeBases": [
    {
      "id": "b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e",
      "chatbotId": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
      "name": "Tài liệu sản phẩm",
      "status": "ready",
      "createdAt": "2026-01-15T09:25:00.000Z",
      "updatedAt": "2026-01-15T09:25:00.000Z"
    }
  ]
}
```

Không truyền `chatbotId`: trả KB của **tất cả** chatbot trong workspace (thực hiện N+1 truy vấn).

### 3.16. `POST /api/v1/knowledge/bases`

Request:

```json
{
  "workspaceId": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  "chatbotId": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
  "name": "Tài liệu sản phẩm",
  "description": "Bỏ qua — bảng không có cột này"
}
```

Response `201`: `{ "knowledgeBase": { ... } }` với `status: "ready"`.

`description` được chấp nhận nhưng **không được lưu** (bảng `knowledge_bases` không có cột tương ứng).

Lỗi: `400`, `403`, `404` (chatbot không thuộc workspace).

### 3.17. `POST /api/v1/knowledge/documents/text`

Nạp tài liệu dạng text. Trả về ngay sau khi đẩy job vào BullMQ.

Request:

```json
{
  "workspaceId": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  "chatbotId": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
  "knowledgeBaseId": "b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e",
  "filename": "bang-gia.md",
  "content": "# Bảng giá\n\nGói Basic: 500.000đ/tháng..."
}
```

| Trường | Kiểu | Bắt buộc | Ràng buộc |
|---|---|---|---|
| `workspaceId` | uuid | Có | — |
| `chatbotId` | uuid | Có | Phải thuộc workspace |
| `knowledgeBaseId` | uuid | Có | Phải thuộc đúng `chatbotId` |
| `filename` | string | Có | 1–255 |
| `content` | string | Có | 1–200.000 ký tự |

Response `202`:

```json
{
  "document": {
    "id": "c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f",
    "knowledgeBaseId": "b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e",
    "name": "bang-gia.md",
    "mimeType": null,
    "sizeBytes": null,
    "status": "pending",
    "rawText": "# Bảng giá\n\nGói Basic: 500.000đ/tháng...",
    "createdAt": "2026-01-15T09:30:00.000Z",
    "updatedAt": "2026-01-15T09:30:00.000Z"
  },
  "queued": true
}
```

Lỗi: `400`, `403`, `404` (`Knowledge base not found for this chatbot/workspace`).

### 3.18. `GET /api/v1/knowledge/documents`

Query: `workspaceId` (tuỳ chọn), `knowledgeBaseId` (tuỳ chọn).

Response `200`:

```json
{
  "documents": [
    {
      "id": "c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f",
      "knowledgeBaseId": "b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e",
      "name": "bang-gia.md",
      "mimeType": null,
      "sizeBytes": null,
      "status": "ready",
      "rawText": "...",
      "createdAt": "2026-01-15T09:30:00.000Z",
      "updatedAt": "2026-01-15T09:30:05.000Z"
    }
  ]
}
```

`status` đi theo chuỗi `pending` → `processing` → `ready` | `error`. Dashboard dùng endpoint này để poll tiến độ.
Nếu xử lý thất bại, `errorMessage` chứa lý do đã chuẩn hoá để người dùng biết cần đổi URL, kiểm tra quota, hoặc thử lại sau; trường này là `null` khi không có lỗi.

### 3.19. `POST /api/v1/knowledge/search`

Tìm kiếm cosine trong phạm vi một chatbot.

Request:

```json
{
  "workspaceId": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  "chatbotId": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
  "query": "Gói Basic giá bao nhiêu?",
  "limit": 5
}
```

| Trường | Kiểu | Bắt buộc | Ràng buộc |
|---|---|---|---|
| `workspaceId` | uuid | Có | — |
| `chatbotId` | uuid | Có | — |
| `query` | string | Có | 1–2000 |
| `limit` | integer | Không | 1–20, mặc định 5 |

Response `200`:

```json
{
  "results": [
    {
      "chunkId": "e5f6a7b8-c9d0-4e1f-8a2b-3c4d5e6f7a8b",
      "documentId": "c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f",
      "filename": "bang-gia.md",
      "chunkIndex": 0,
      "content": "# Bảng giá\n\nGói Basic: 500.000đ/tháng...",
      "distance": 0.1769,
      "similarity": 0.8231
    }
  ]
}
```

`distance` là cosine distance (`<=>` của pgvector), `similarity = max(0, 1 - distance)` làm tròn 4 chữ số. Không có ngưỡng tối thiểu: kết quả luôn trả đủ `limit` chunk nếu dữ liệu đủ.

Lỗi: `400`, `403`, `500` nếu gọi Gemini embedding thất bại (message chung).

### 3.20. `GET /api/v1/chat/widget-config/:chatbotId`

Công khai. Widget gọi endpoint này khi khởi tạo. Không kiểm tra `chatbot.status`.

Trong production, domain phải được khai báo trong allowlist của chatbot; thiếu `Origin`/`Referer` hoặc domain không khớp sẽ trả `403`.

Response `200`:

```json
{
  "chatbotId": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
  "name": "Trợ lý bán hàng",
  "widgetConfig": {
    "themeColor": "#2563eb",
    "position": "bottom-right",
    "launcherIcon": "chat",
    "welcomeMessage": "Xin chào! Tôi là Trợ lý bán hàng. Tôi có thể giúp gì cho bạn?",
    "placeholder": "Nhập câu hỏi của bạn...",
    "botTitle": "Trợ lý bán hàng",
    "showBranding": true
  }
}
```

Giá trị mặc định khi `widgetConfig` thiếu khoá: `themeColor = #2563eb`, `position = bottom-right`, `launcherIcon = chat`, `welcomeMessage = "Xin chào! Tôi là <tên chatbot>. Tôi có thể giúp gì cho bạn?"`, `placeholder = "Nhập câu hỏi của bạn..."`, `botTitle = <tên chatbot>`, `showBranding = true`.

Lỗi: `400` (`{ "error": "ValidationError" }` khi `chatbotId` không phải uuid), `403` (domain bị chặn), `404` (`Chatbot not found`).

### 3.21. `POST /api/v1/chat/stream`

Công khai, trả SSE. Xem [mục 4](#4-contract-sse).

Request:

```json
{
  "chatbotId": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
  "sessionId": "6f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b",
  "message": "Gói Basic giá bao nhiêu?"
}
```

| Trường | Kiểu | Bắt buộc | Ràng buộc |
|---|---|---|---|
| `chatbotId` | uuid | Có | — |
| `sessionId` | string | Không | 1–255, mặc định `"default-session"`. Chính là `visitor_id` của hội thoại |
| `message` | string | Có | 1–8000 |

Luồng xử lý: kiểm tra domain trước khi mở SSE → kiểm tra chatbot tồn tại và `status = active` → lấy/tạo hội thoại theo `(chatbotId, sessionId)` → lưu tin nhắn user → lấy 8 tin nhắn gần nhất → tìm 5 chunk liên quan → gọi Gemini stream → lưu tin nhắn assistant → ghi `usage_logs`.

Lỗi trước khi stream: `400` JSON khi dữ liệu sai, `403` nếu domain không được phép, `429` nếu vượt giới hạn gửi tin. Lỗi trong stream: `event: error`.

### 3.22. `GET /health`

Response `200`:

```json
{ "status": "ok", "timestamp": "2026-01-15T09:35:00.000Z" }
```

Không kiểm tra kết nối PostgreSQL/Redis — chỉ xác nhận tiến trình HTTP còn sống.

### 3.23. `POST /api/v1/knowledge/documents/url`

Thêm URL trang HTML hoặc sitemap vào knowledge base. Trả `202` khi job đã được đưa vào BullMQ; theo dõi trạng thái bằng `GET /api/v1/knowledge/documents`.

Request:

```json
{
  "workspaceId": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  "chatbotId": "8ac099e3-edb4-44e0-a95b-a8f9e7f539dd",
  "knowledgeBaseId": "b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e",
  "url": "https://example.com/sitemap.xml"
}
```

| Trường | Kiểu | Bắt buộc | Ràng buộc |
|---|---|---|---|
| `workspaceId` | uuid | Có | — |
| `chatbotId` | uuid | Có | Phải thuộc workspace |
| `knowledgeBaseId` | uuid | Có | Phải thuộc chatbot |
| `url` | URL | Có | HTTP/HTTPS, tối đa 2048 ký tự |

Crawler chỉ đọc HTML tĩnh và sitemap trên cùng origin; tối đa 50 trang, 5 sitemap, 1 MB mỗi phản hồi và 200.000 ký tự tổng cộng. Chỉ cổng HTTP/HTTPS mặc định được chấp nhận; DNS phải phân giải tới IP công khai; redirect phải giữ hostname/cổng và không được hạ HTTPS xuống HTTP. Không thực thi JavaScript, tải tài nguyên trang hay theo link sang domain khác.

Lỗi: `400` (URL/input không hợp lệ), `403` (địa chỉ không công khai hoặc redirect không được phép), `404` (chatbot/knowledge base không thuộc workspace), `413` (phản hồi vượt kích thước), `202` khi đã xếp hàng. Lỗi phát sinh trong lúc crawl được ghi vào trạng thái tài liệu `error`.

### 3.24. `GET /api/v1/chatbots/:chatbotId/api-keys`

Liệt kê key của chatbot. Yêu cầu JWT, `workspaceId` dạng UUID trong query và role `owner` hoặc `admin`. Secret gốc không bao giờ được trả về từ API liệt kê.

Response `200`:

```json
{
  "apiKeys": [
    {
      "id": "c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f",
      "name": "Ứng dụng iOS",
      "keyPrefix": "bf_live_12345678",
      "createdAt": "2026-01-15T09:30:00.000Z",
      "lastUsedAt": null,
      "revokedAt": null
    }
  ]
}
```

### 3.25. `POST /api/v1/chatbots/:chatbotId/api-keys`

Tạo API key `bf_live_...`; chỉ workspace gói Edition/Premium được tạo key. Yêu cầu JWT và role `owner` hoặc `admin`.

Request: `{ "workspaceId": "<uuid>", "name": "Ứng dụng iOS" }` (`name`: 1–100 ký tự).

Response `201` trả `apiKey` gồm `id`, `name`, `keyPrefix`, `createdAt` và `secret`. **Secret chỉ hiển thị một lần**; database chỉ lưu SHA-256 hash. Sao chép và cất secret ở nơi an toàn.

Lỗi: `400` (validate), `403` (thiếu quyền hoặc plan không hỗ trợ), `404` (chatbot không thuộc workspace).

### 3.26. `DELETE /api/v1/chatbots/:chatbotId/api-keys/:apiKeyId`

Thu hồi key (soft revoke), không xóa lịch sử. Yêu cầu JWT, `workspaceId` dạng UUID trong query và role `owner` hoặc `admin`. Key đã thu hồi hoặc bị tắt do workspace downgrade sẽ không xác thực được.

Response `200`: `{ "apiKey": { "id": "<uuid>", "revokedAt": "<timestamp>" } }`.

### 3.27. `POST /api/v1/client/chat`

REST chat đồng bộ cho ứng dụng mobile hoặc backend tùy chỉnh; không nhận JWT. Key phải gắn với một chatbot đang được phép dùng API. Hạn mức request hiện tại là 15 lần/phút/IP.

Gửi secret bằng `Authorization: Bearer bf_live_...` hoặc `x-api-key: bf_live_...`. Không nhúng secret trong mã frontend/browser.

Request:

```json
{ "message": "Xin chào", "visitorId": "visitor-123" }
```

`message` bắt buộc, 1–8000 ký tự; `visitorId` tuỳ chọn, tối đa 255 ký tự. Response `200` gồm `answer`, `conversationId`, `messageId`, `responseTimeMs`, `tokensUsed` và `citations`. API này là REST chat tổng quát; webhook/tích hợp trực tiếp Zalo OA và Facebook Messenger chưa thuộc phạm vi.

Lỗi: `400` (validate), `401` (API key không hợp lệ/đã thu hồi/plan không còn quyền), `429` (vượt rate limit).

---

## 4. Contract SSE

### 4.1. Header

| Header | Giá trị |
|---|---|
| `Content-Type` | `text/event-stream; charset=utf-8` |
| `Cache-Control` | `no-cache, no-transform` |
| `Connection` | `keep-alive` |
| `X-Accel-Buffering` | `no` |
| `Access-Control-Allow-Origin` | Origin của request hoặc `*` |

### 4.2. Sự kiện

| Event | Data |
|---|---|
| `token` | `{"text":"..."}` |
| `done` | `{"conversationId":"uuid","messageId":"uuid","responseTimeMs":2310,"tokensUsed":512,"citations":[{"documentId":"uuid","filename":"bang-gia.md","similarity":0.8231}]}` |
| `error` | `{"message":"..."}` |

`citations` chứa **toàn bộ** chunk đã dùng làm ngữ cảnh (tối đa 5), không chỉ những chunk thực sự được model trích dẫn.

### 4.3. Ví dụ luồng đầy đủ

```
event: token
data: {"text":"Gói "}

event: token
data: {"text":"Basic có giá 500.000đ/tháng."}

event: done
data: {"conversationId":"a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d","messageId":"b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e","responseTimeMs":2310,"tokensUsed":512,"citations":[{"documentId":"c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f","filename":"bang-gia.md","similarity":0.8231}]}
```

### 4.4. Lỗi có thể gặp trong stream

| `message` | Nguyên nhân |
|---|---|
| `Chatbot not found` | `chatbotId` không tồn tại |
| `Chatbot is not active` | `chatbots.status` khác `active` |
| `Domain "<host>" is not allowed for this chatbot` | Origin/Referer không khớp allowlist |
| `A valid Origin or Referer header is required for this chatbot` | Request thiếu header hợp lệ trong production |
| `Rate limit exceeded, retry in ...` | Đã gửi quá 15 request/phút/IP tới endpoint gửi tin widget; HTTP 429 |
| `Hệ thống AI (<model>) đang quá tải tạm thời. Vui lòng thử lại sau vài giây.` | Gemini trả 503 sau 3 lần thử |
| `Gemini (<model>) error (429): ...` | Hết quota/rate limit |
| `Missing GEMINI_API_KEY in environment variables` | Thiếu biến môi trường |

---

## 5. Ví dụ curl

### 5.1. Đăng ký và lấy token

```bash
curl -s -X POST http://localhost:3001/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"an@acme.vn","password":"matkhau123","fullName":"Nguyễn Văn An","workspaceName":"Acme Việt Nam"}'
```

```bash
TOKEN=$(curl -s -X POST http://localhost:3001/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"an@acme.vn","password":"matkhau123"}' | jq -r .accessToken)

WS=$(curl -s http://localhost:3001/api/v1/workspaces \
  -H "Authorization: Bearer $TOKEN" | jq -r '.workspaces[0].id')
```

### 5.2. Tạo chatbot

```bash
BOT=$(curl -s -X POST http://localhost:3001/api/v1/chatbots \
  -H "Authorization: Bearer $TOKEN" \
  -H "x-workspace-id: $WS" \
  -H 'Content-Type: application/json' \
  -d '{"workspaceId":"'"$WS"'","name":"Trợ lý bán hàng","systemPrompt":"Bạn là trợ lý bán hàng của Acme."}' \
  | jq -r .chatbot.id)
```

### 5.3. Tạo knowledge base và nạp tài liệu

```bash
KB=$(curl -s -X POST http://localhost:3001/api/v1/knowledge/bases \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"workspaceId":"'"$WS"'","chatbotId":"'"$BOT"'","name":"Tài liệu sản phẩm"}' \
  | jq -r .knowledgeBase.id)

curl -s -X POST http://localhost:3001/api/v1/knowledge/documents/text \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"workspaceId":"'"$WS"'","chatbotId":"'"$BOT"'","knowledgeBaseId":"'"$KB"'","filename":"bang-gia.md","content":"# Bảng giá\n\nGói Basic: 500.000đ/tháng."}'

# Poll trạng thái tài liệu
curl -s "http://localhost:3001/api/v1/knowledge/documents?knowledgeBaseId=$KB" \
  -H "Authorization: Bearer $TOKEN" | jq '.documents[].status'
```

### 5.4. Tìm kiếm ngữ nghĩa

```bash
curl -s -X POST http://localhost:3001/api/v1/knowledge/search \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"workspaceId":"'"$WS"'","chatbotId":"'"$BOT"'","query":"Gói Basic giá bao nhiêu?","limit":3}' \
  | jq '.results[] | {filename, similarity}'
```

### 5.5. Chat streaming

```bash
curl -N -X POST http://localhost:3001/api/v1/chat/stream \
  -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:5174' \
  -d '{"chatbotId":"'"$BOT"'","sessionId":"demo-session-1","message":"Gói Basic giá bao nhiêu?"}'
```

`-N` để tắt buffer của curl, nhờ đó thấy từng `event: token` ngay khi server đẩy xuống.

### 5.6. Cấu hình domain allowlist

```bash
curl -s -X POST "http://localhost:3001/api/v1/chatbots/$BOT/domains" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"domain":"acme.vn"}'

curl -s "http://localhost:3001/api/v1/chatbots/$BOT/domains" \
  -H "Authorization: Bearer $TOKEN" | jq
```

### 5.7. Health check

```bash
curl -s http://localhost:3001/health
```

### 5.8. Nạp website từ sitemap

```bash
curl -s -X POST http://localhost:3001/api/v1/knowledge/documents/url \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"workspaceId":"'"$WS"'","chatbotId":"'"$BOT"'","knowledgeBaseId":"'"$KB"'","url":"https://example.com/sitemap.xml"}'
```

### 5.9. Tạo key và gọi REST chat

Chỉ owner/admin của workspace Edition/Premium có thể tạo key. Lưu secret từ response ngay lúc tạo:

```bash
API_KEY=$(curl -s -X POST "http://localhost:3001/api/v1/chatbots/$BOT/api-keys" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"workspaceId":"'"$WS"'","name":"Ứng dụng mobile"}' | jq -r .apiKey.secret)

curl -s -X POST http://localhost:3001/api/v1/client/chat \
  -H "Authorization: Bearer $API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"message":"Xin chào","visitorId":"mobile-visitor-123"}'
```

---

## 6. Ma trận lỗi theo endpoint

| Endpoint | 400 | 401 | 403 | 404 | 409 | 500 |
|---|---|---|---|---|---|---|
| `POST /auth/register` | validate | — | — | — | email trùng | lỗi DB |
| `POST /auth/login` | validate | sai thông tin | — | — | — | lỗi DB |
| `GET /auth/me` | — | token | — | user không tồn tại | — | — |
| `GET/POST /workspaces` | validate | token | — | — | — | — |
| `GET /models` | — | token | — | — | — | — |
| `GET /chatbots` | query/workspace | token | không là member | — | — | header workspace sai định dạng |
| `POST /chatbots` | validate | token | thiếu role | — | — | — |
| `GET/PATCH/DELETE /chatbots/:id` | id/validate | token | thiếu role | không tìm thấy | — | — |
| `.../domains` | validate/domain sai | token | thiếu role | chatbot/domain | — | — |
| `GET/POST /knowledge/bases` | validate | token | thiếu role | chatbot | — | — |
| `POST /knowledge/documents/text` | validate | token | thiếu role | KB/chatbot | — | lỗi hàng đợi |
| `GET /knowledge/documents` | query | token | thiếu role | — | — | — |
| `POST /knowledge/search` | validate | token | thiếu role | chatbot | — | lỗi Gemini |
| `GET /chat/widget-config/:id` | id | — | domain | chatbot | — | — |
| `POST /chat/stream` | validate | — | domain/status | — | — | — |
| `GET /health` | — | — | — | — | — | — |
