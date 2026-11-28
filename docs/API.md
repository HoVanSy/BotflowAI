# API Reference

> Base URL: `https://api.botflow-ai.com/v1`
> Authentication: `Authorization: Bearer {token}`
> Content-Type: `application/json`

---

## Authentication

### POST /auth/register
Đăng ký tài khoản mới.

**Request Body:**
```json
{
  "name": "Nguyen Van A",
  "email": "user@example.com",
  "password": "StrongPass123!",
  "password_confirmation": "StrongPass123!"
}
```

**Response 201:**
```json
{
  "data": {
    "user": { "id": 1, "name": "Nguyen Van A", "email": "user@example.com" },
    "token": "1|abc123..."
  }
}
```

---

### POST /auth/login
Đăng nhập.

**Request Body:**
```json
{ "email": "user@example.com", "password": "StrongPass123!" }
```

**Response 200:**
```json
{ "data": { "token": "1|abc123...", "expires_at": "2024-12-31T00:00:00Z" } }
```

---

## Bots

### GET /bots
Lấy danh sách bot của tổ chức.

**Query Params:** `page`, `per_page`, `channel`

**Response 200:**
```json
{
  "data": [
    { "id": 1, "name": "Support Bot", "channel": "web", "is_active": true }
  ],
  "meta": { "current_page": 1, "total": 10 }
}
```

---

### POST /bots
Tạo bot mới.

**Request Body:**
```json
{
  "name": "Support Bot",
  "description": "Bot hỗ trợ khách hàng",
  "channel": "web"
}
```

**Response 201:**
```json
{
  "data": {
    "id": 1,
    "name": "Support Bot",
    "webhook_token": "tok_xxx",
    "created_at": "2024-01-01T00:00:00Z"
  }
}
```

---

### PUT /bots/{id}
Cập nhật bot.

### DELETE /bots/{id}
Xóa bot.

---

## Flows

### GET /bots/{botId}/flows
Danh sách flows của bot.

### POST /bots/{botId}/flows
Tạo flow mới.

**Request Body:**
```json
{
  "name": "Main Flow",
  "nodes": [
    {
      "id": "node-1",
      "type": "message",
      "position": { "x": 100, "y": 100 },
      "config": { "text": "Xin chào! Tôi có thể giúp gì cho bạn?" }
    }
  ],
  "edges": [
    { "id": "e1", "source": "node-1", "target": "node-2" }
  ]
}
```

---

## Sessions & Messages

### GET /bots/{botId}/sessions
Lịch sử hội thoại.

**Query Params:** `start_date`, `end_date`, `page`

### GET /sessions/{sessionId}/messages
Tin nhắn trong session.

---

## Webhook Incoming

### POST /webhook/{token}
Nhận tin nhắn từ kênh ngoài.

**Request Body:**
```json
{
  "channel_user_id": "user_tele_123",
  "message": "Tôi muốn đặt hàng",
  "timestamp": 1700000000
}
```

**Response 200:**
```json
{ "status": "queued", "session_id": "uuid-xxx" }
```

---

## Error Responses

| Code | Meaning |
|------|---------|
| 400 | Bad Request – dữ liệu không hợp lệ |
| 401 | Unauthorized – thiếu hoặc sai token |
| 403 | Forbidden – không có quyền |
| 404 | Not Found |
| 422 | Validation Error |
| 429 | Too Many Requests |
| 500 | Internal Server Error |

**Validation Error Format:**
```json
{
  "message": "The given data was invalid.",
  "errors": {
    "email": ["The email field is required."]
  }
}
```
