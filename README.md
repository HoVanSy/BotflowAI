# 🤖 BotFlow AI

> Nền tảng xây dựng và quản lý chatbot AI tự động hóa quy trình kinh doanh.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Laravel](https://img.shields.io/badge/Laravel-11-red.svg)](https://laravel.com)
[![Vue](https://img.shields.io/badge/Vue-3-green.svg)](https://vuejs.org)
[![Docker](https://img.shields.io/badge/Docker-ready-blue.svg)](https://docker.com)

---

## ✨ Tính năng chính

- 🎨 **Flow Editor trực quan** – Kéo thả node thiết kế chatbot
- 🧠 **Đa LLM** – Tích hợp OpenAI GPT-4, Google Gemini, Anthropic Claude
- 🌐 **Đa kênh** – Web Widget, Telegram, Zalo OA
- 📊 **Analytics** – Dashboard thống kê hội thoại thời gian thực
- 🔒 **Bảo mật** – Auth với Laravel Sanctum, mã hóa API Keys
- ⚡ **Queue-based** – Xử lý bất đồng bộ với Laravel Horizon + Redis

---

## 📁 Cấu trúc dự án

```
botflow-ai/
├── frontend/          # Vue 3 + TypeScript + Vite
│   └── src/
│       ├── assets/    # Hình ảnh, fonts, icons
│       ├── components/# UI Components tái sử dụng
│       ├── layouts/   # Layout templates
│       ├── pages/     # Route pages
│       ├── router/    # Vue Router config
│       ├── stores/    # Pinia state management
│       ├── services/  # API service layer (Axios)
│       └── types/     # TypeScript type definitions
│
├── backend/           # Laravel 11 REST API
│   ├── app/
│   │   ├── Http/Controllers/  # API Controllers
│   │   ├── Models/            # Eloquent Models
│   │   ├── Services/          # Business Logic
│   │   ├── Jobs/              # Queue Jobs
│   │   └── Policies/          # Authorization Policies
│   ├── database/
│   │   ├── migrations/        # DB Schema migrations
│   │   └── seeders/           # Data seeders
│   └── routes/                # API route definitions
│
├── infrastructure/    # DevOps & Config
│   ├── docker/        # Dockerfile & docker-compose
│   └── nginx/         # Nginx server config
│
└── docs/              # Tài liệu dự án
    ├── SRS.md         # Software Requirements Specification
    ├── TDD.md         # Technical Design Document
    ├── DATABASE.md    # Database Schema Design
    ├── API.md         # API Reference
    └── DEPLOYMENT.md  # Hướng dẫn triển khai
```

---

## 🚀 Khởi động nhanh

### Yêu cầu
- Docker >= 24.0
- Docker Compose >= 2.20
- Node.js >= 20 (dev)
- PHP >= 8.2 (dev)

### Development

```bash
# 1. Clone repo
git clone https://github.com/your-org/botflow-ai.git
cd botflow-ai

# 2. Backend setup
cd backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate --seed

# 3. Frontend setup
cd ../frontend
npm install
npm run dev

# 4. Hoặc chạy toàn bộ bằng Docker
docker compose -f infrastructure/docker/docker-compose.yml up -d
```

---

## 📚 Tài liệu

| Tài liệu | Mô tả |
|----------|-------|
| [SRS.md](docs/SRS.md) | Đặc tả yêu cầu phần mềm |
| [TDD.md](docs/TDD.md) | Thiết kế kỹ thuật |
| [DATABASE.md](docs/DATABASE.md) | Thiết kế cơ sở dữ liệu |
| [API.md](docs/API.md) | Tài liệu API |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Hướng dẫn triển khai |

---

## 🤝 Đóng góp

1. Fork repo
2. Tạo branch: `git checkout -b feature/ten-tinh-nang`
3. Commit: `git commit -m 'feat: thêm tính năng X'`
4. Push: `git push origin feature/ten-tinh-nang`
5. Tạo Pull Request

---

## 📄 License

MIT License – xem file [LICENSE](LICENSE)
