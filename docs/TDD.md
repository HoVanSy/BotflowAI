# Technical Design Document (TDD)

## 1. Kiến trúc tổng thể

```
┌─────────────────────────────────────────────────────────┐
│                     Client Layer                        │
│              Vue 3 SPA (Vite + TypeScript)              │
└─────────────────────┬───────────────────────────────────┘
                      │ HTTPS / WebSocket
┌─────────────────────▼───────────────────────────────────┐
│                    API Gateway                          │
│                  Nginx (Reverse Proxy)                  │
└──────────┬──────────────────────────┬───────────────────┘
           │                          │
┌──────────▼──────────┐  ┌────────────▼──────────────────┐
│   Laravel Backend   │  │      Queue Worker             │
│   REST API + SSE    │  │   Laravel Horizon (Redis)     │
└──────────┬──────────┘  └────────────┬──────────────────┘
           │                          │
┌──────────▼──────────────────────────▼──────────────────┐
│                    Data Layer                          │
│    MySQL (Primary)  │  Redis (Cache/Queue/Session)     │
└────────────────────────────────────────────────────────┘
```

## 2. Stack Công nghệ

### Frontend
| Thành phần | Công nghệ | Phiên bản |
|------------|-----------|-----------|
| Framework | Vue 3 | ^3.4 |
| Build Tool | Vite | ^5.0 |
| State | Pinia | ^2.1 |
| Router | Vue Router | ^4.3 |
| HTTP Client | Axios | ^1.6 |
| UI Library | Tailwind CSS | ^3.4 |
| Flow Editor | Vue Flow | ^1.0 |

### Backend
| Thành phần | Công nghệ | Phiên bản |
|------------|-----------|-----------|
| Framework | Laravel | ^11.0 |
| Auth | Laravel Sanctum | ^4.0 |
| Queue | Laravel Horizon | ^5.0 |
| Cache/Queue | Redis | ^7.0 |
| ORM | Eloquent | - |
| Scheduler | Laravel Scheduler | - |

### Infrastructure
| Thành phần | Công nghệ |
|------------|-----------|
| Container | Docker + Docker Compose |
| Web Server | Nginx |
| Database | MySQL 8.0 |
| Cache | Redis 7 |
| CI/CD | GitHub Actions |

## 3. Thiết kế Module

### 3.1 Flow Engine
```
FlowRunner
  ├── NodeResolver        → Xác định loại node
  ├── ConditionEvaluator  → Đánh giá điều kiện rẽ nhánh
  ├── AINodeHandler       → Gọi LLM API
  ├── WebhookDispatcher   → Gửi webhook ra ngoài
  └── SessionContext      → Quản lý biến session
```

### 3.2 AI Integration
- Adapter Pattern: mỗi LLM provider implement `AIProviderInterface`
- Retry với exponential backoff khi gọi API thất bại
- Streaming response qua Server-Sent Events (SSE)

## 4. Bảo mật
- API Authentication: Bearer Token (Sanctum)
- Rate Limiting: 60 req/min per IP, 300 req/min per user
- Input sanitization: tất cả input đi qua Form Request Validation
- Mã hóa API Keys của provider: AES-256-CBC trước khi lưu DB
