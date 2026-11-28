# Deployment Guide

## 1. Yêu cầu môi trường

| Thành phần | Yêu cầu tối thiểu |
|------------|------------------|
| CPU | 2 vCPU |
| RAM | 4 GB |
| Disk | 40 GB SSD |
| OS | Ubuntu 22.04 LTS |
| Docker | >= 24.0 |
| Docker Compose | >= 2.20 |

---

## 2. Triển khai bằng Docker Compose

### 2.1 Clone & cấu hình
```bash
git clone https://github.com/your-org/botflow-ai.git
cd botflow-ai

# Backend env
cp backend/.env.example backend/.env

# Cập nhật các biến bắt buộc
nano backend/.env
```

**Các biến quan trọng trong `.env`:**
```env
APP_ENV=production
APP_KEY=            # php artisan key:generate
DB_HOST=mysql
DB_DATABASE=botflow_ai
DB_USERNAME=botflow
DB_PASSWORD=secret

REDIS_HOST=redis

OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...
```

### 2.2 Build & Start
```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d --build
```

### 2.3 Khởi tạo Database
```bash
docker compose exec backend php artisan migrate --seed
docker compose exec backend php artisan storage:link
```

---

## 3. Cấu hình Nginx

File cấu hình: `infrastructure/nginx/botflow-ai.conf`

```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /etc/ssl/certs/botflow.crt;
    ssl_certificate_key /etc/ssl/private/botflow.key;

    # Frontend
    location / {
        root /var/www/frontend/dist;
        try_files $uri $uri/ /index.html;
    }

    # Backend API
    location /api {
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # Webhook
    location /webhook {
        proxy_pass http://backend:8000;
    }
}
```

---

## 4. CI/CD với GitHub Actions

File: `.github/workflows/deploy.yml`

```yaml
name: Deploy to Production
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: SSH Deploy
        uses: appleboy/ssh-action@master
        with:
          host: ${{ secrets.HOST }}
          username: ${{ secrets.USER }}
          key: ${{ secrets.SSH_KEY }}
          script: |
            cd /opt/botflow-ai
            git pull origin main
            docker compose up -d --build
            docker compose exec backend php artisan migrate --force
```

---

## 5. Backup Database

```bash
# Backup
docker compose exec mysql mysqldump -u botflow -psecret botflow_ai > backup_$(date +%Y%m%d).sql

# Restore
docker compose exec -T mysql mysql -u botflow -psecret botflow_ai < backup_20240101.sql
```

---

## 6. Monitoring

- **Laravel Horizon**: `https://yourdomain.com/horizon` – monitor queue jobs
- **Laravel Telescope** (dev only): debug queries, logs, requests
- **Uptime**: dùng UptimeRobot hoặc BetterUptime để ping `/api/health`
