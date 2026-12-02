# DEPLOYMENT — Triển khai BotFlow AI

| Mục | Giá trị |
|---|---|
| Phiên bản tài liệu | 2.0 |
| Phạm vi | API (Fastify), Web (React), Widget (IIFE), PostgreSQL 16 + pgvector, Redis 7 |
| Trạng thái hạ tầng | `docker-compose` chỉ chạy được `postgres` + `redis`; **api/web/worker chưa có Dockerfile** |
| Nguồn sự thật | `infrastructure/docker/docker-compose.yml`, `infrastructure/nginx/default.conf`, `package.json` |

---

## 1. Yêu cầu hạ tầng

### 1.1. Tối thiểu (một máy)

| Thành phần | Yêu cầu |
|---|---|
| CPU / RAM | 2 vCPU / 4 GB (đủ cho API + Postgres + Redis ở mức nhỏ) |
| Ổ đĩa | 20 GB SSD (tăng theo dung lượng tài liệu và vector) |
| OS | Linux (khuyến nghị), macOS, Windows + Docker |
| Node.js | >= 20 |
| pnpm | >= 9 |
| Docker Engine + Compose v2 | Để chạy PostgreSQL/Redis |
| PostgreSQL | 16 **có extension pgvector** (bắt buộc) |
| Redis | 7 |
| Mạng ra ngoài | HTTPS tới `generativelanguage.googleapis.com` |
| Gemini API key | Bắt buộc |

### 1.2. Sản phẩm cần cài

| Tiến trình | Vai trò | Cổng |
|---|---|---|
| API (Node) | HTTP + SSE + worker nền | 3001 (mặc định, đổi bằng `PORT`) |
| Web (tĩnh) | Dashboard React đã build | 80/443 qua Nginx |
| Widget (tĩnh) | `botflow-widget.iife.js` phục vụ qua CDN/static host | 443 |
| PostgreSQL | Dữ liệu + vector | 5432 (không nên mở ra Internet) |
| Redis | Hàng đợi BullMQ | 6379 (không nên mở ra Internet) |

---

## 2. Docker Compose

### 2.1. Nội dung thực tế

File `infrastructure/docker/docker-compose.yml` khai báo 5 service: `api`, `web`, `worker`, `postgres`, `redis`.

Phần **chạy được** (2 service hạ tầng):

| Service | Image | Cổng | Volume | Ghi chú |
|---|---|---|---|---|
| `postgres` | `pgvector/pgvector:pg16` | `5432:5432` | `pgdata:/var/lib/postgresql/data` | `POSTGRES_USER=botflow`, `POSTGRES_PASSWORD=botflow_dev_password`, `POSTGRES_DB=botflow_ai`; `restart: unless-stopped` |
| `redis` | `redis:7-alpine` | `6379:6379` | `redisdata:/data` | `restart: unless-stopped` |

Mạng: `botflow-net` (bridge). Volume: `pgdata`, `redisdata`.

### 2.2. Phần chưa chạy được

Ba service `api`, `web`, `worker` đều `build` từ `../../apps/api` hoặc `../../apps/web` với `dockerfile: Dockerfile`. **Các Dockerfile này không tồn tại trong repo**, nên `docker compose up -d` (không giới hạn service) sẽ thất bại ở bước build.

Ngoài ra, nội dung các service này còn lệch với code hiện tại:

| Vấn đề | Chi tiết |
|---|---|
| Cổng API | Compose map `"3000:3000"` nhưng API lắng nghe `PORT` mặc định **3001**; muốn khớp phải đặt `PORT=3000` trong service |
| Biến LLM | Còn `OPENAI_API_KEY=${OPENAI_API_KEY}`, thiếu `GEMINI_API_KEY`, `GEMINI_EMBEDDING_MODEL`, `CORS_ORIGIN`, `JWT_EXPIRES_IN` |
| Worker riêng | `command: node dist/worker.js` — file `dist/worker.js` không tồn tại; worker đang chạy bên trong tiến trình API |
| Build context | `context: ../../apps/api` không bao gồm lockfile/workspace, sẽ không cài được dependency theo pnpm workspace nếu chỉ copy thư mục app |

### 2.3. Cách chạy đúng hiện tại

```bash
# Chỉ bật hạ tầng
docker compose -f infrastructure/docker/docker-compose.yml up -d postgres redis

# Kiểm tra
docker compose -f infrastructure/docker/docker-compose.yml ps
docker compose -f infrastructure/docker/docker-compose.yml logs -f postgres redis
```

Sau khi có 2 container này, chạy API/Web/Widget trực tiếp bằng Node (xem mục 4).

### 2.4. Nếu tự viết Dockerfile

Cần bổ sung tối thiểu 3 file (chưa có trong repo):

| File | Nội dung cần có |
|---|---|
| `apps/api/Dockerfile` | Base `node:20-alpine`; copy `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `package.json`, `apps/api/package.json`; `pnpm install --frozen-lockfile --filter @botflow-ai/api...`; `pnpm --filter @botflow-ai/api build`; `CMD ["node","dist/index.js"]`; expose 3001 |
| `apps/web/Dockerfile` | Stage build `node:20-alpine` + `pnpm build:web`; stage runtime `nginx:alpine` copy `apps/web/dist` vào `/usr/share/nginx/html` và `infrastructure/nginx/default.conf` |
| `apps/widget/Dockerfile` | Stage build `pnpm build:widget`; stage runtime static (nginx) phục vụ `dist/botflow-widget.iife.js` |

Lưu ý khi build API: `tsc` biên dịch `src/**/*` ra `dist/` (xem `apps/api/tsconfig.json`: `rootDir: ./src`, `outDir: ./dist`), nên entry sau build là `dist/index.js`.

---

## 3. Cấu hình biến môi trường production

### 3.1. API

```dotenv
NODE_ENV=production
PORT=3001
HOST=0.0.0.0

DATABASE_URL=postgresql://botflow:<mat-khau-manh>@postgres:5432/botflow_ai
REDIS_URL=redis://:<mat-khau-redis>@redis:6379

JWT_SECRET=<chuoi-ngau-nhien-64-ky-tu>
JWT_EXPIRES_IN=7d

CORS_ORIGIN=https://app.botflow.vn,https://botflow.vn
TRUST_PROXY=10.0.0.10

GEMINI_API_KEY=<gemini-api-key-production>
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
```

| Biến | Bắt buộc | Ghi chú production |
|---|---|---|
| `NODE_ENV` | Nên đặt | `production` bật allowlist CORS thật và tắt bypass domain `localhost` |
| `PORT` / `HOST` | Không | Mặc định `3001` / `0.0.0.0` |
| `DATABASE_URL` | Có | Trỏ hostname nội bộ (`postgres`), không dùng `localhost` trong container |
| `REDIS_URL` | Có | Dùng cho BullMQ và rate limit widget; rate limit lưu trong Redis để đồng bộ giữa nhiều API instance. Phần BullMQ hiện **không** hỗ trợ TLS qua `rediss://`. |
| `JWT_SECRET` | **Bắt buộc** | Thiếu thì API ném lỗi ngay khi khởi động |
| `JWT_EXPIRES_IN` | Không | Mặc định `7d` |
| `CORS_ORIGIN` | Có | Danh sách domain dashboard phân tách bằng dấu phẩy, so khớp tuyệt đối. Widget endpoint dùng allowlist theo từng chatbot; các request vẫn phải qua kiểm tra `Origin`/`Referer` ở API. |
| `TRUST_PROXY` | Không | Danh sách IP/CIDR proxy đáng tin cậy, phân tách bằng dấu phẩy. Chỉ khai báo proxy do bạn quản lý; không đặt `*`/trust toàn bộ vì client có thể giả mạo IP. |
| `GEMINI_API_KEY` | **Bắt buộc** | Chỉ đặt ở server; code cũng đọc alias `GOOGLE_API_KEY` |
| `GEMINI_DEFAULT_MODEL` | Không | Hiện **không được code đọc**; model mặc định hardcode `gemini-4-hydrogen` |
| `GEMINI_EMBEDDING_MODEL` | Không | Mặc định `gemini-embedding-001` |

### 3.2. Web (build-time)

Vite nhúng biến `VITE_*` vào bundle lúc build, **không** đọc lúc chạy:

```dotenv
VITE_API_URL=https://api.botflow.vn
VITE_WIDGET_URL=https://cdn.botflow.vn
```

Đổi giá trị này bắt buộc phải build lại `apps/web`.

### 3.3. Nguyên tắc quản lý bí mật

- Không commit `.env` (`.gitignore` đã bỏ qua `.env` và `.env.*`).
- `JWT_SECRET` và `GEMINI_API_KEY` nên đặt qua secret manager của nền tảng hoặc file mount, không nằm trong image.
- Mỗi môi trường (dev/staging/prod) dùng key riêng.

---

## 4. Chạy từng thành phần

### 4.1. Chuẩn bị database (một lần)

```bash
# Áp schema — lưu ý: đây là lệnh phá huỷ tiềm năng, không dùng tuỳ tiện trên DB production có dữ liệu
pnpm --filter @botflow-ai/api db:push

# Seed model mặc định
pnpm --filter @botflow-ai/api db:setup:models
```

Schema phiên bản mới bổ sung `documents.source_url` và bảng `chatbot_api_keys` cho crawler/API key. Trước khi phát hành phiên bản có hai tính năng này, backup database rồi áp schema mới bằng quy trình migration của môi trường hoặc `pnpm --filter @botflow-ai/api db:push` sau khi đã rà soát thay đổi; không áp dụng trực tiếp lên production khi chưa kiểm tra backup và kế hoạch rollback.

Lần đầu chạy API, `startRagWorker()` sẽ thực thi:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
ALTER TABLE document_chunks ALTER COLUMN embedding TYPE vector(768) USING embedding::vector;
```

Cần đảm bảo user DB có quyền `ALTER TABLE` và extension `vector` khả dụng (image `pgvector/pgvector:pg16` đã có). Nếu bước này lỗi, API **vẫn chạy** nhưng chỉ ghi `console.warn` và tìm kiếm vector sẽ hỏng.

### 4.2. API

```bash
# Build
pnpm --filter @botflow-ai/api build

# Chạy (CWD phải là apps/api để dotenv đọc đúng apps/api/.env)
cd apps/api
node dist/index.js
```

Hoặc chạy dev bằng `tsx watch`:

```bash
pnpm --filter @botflow-ai/api dev
```

Khuyến nghị dùng process manager (systemd, PM2, Docker, Kubernetes) để tự khởi động lại. Nếu chạy nhiều instance, phải tách worker ra trước (xem TDD mục 7).

### 4.3. Web

```bash
pnpm --filter @botflow-ai/web build
# Kết quả: apps/web/dist/  → copy lên web server / Nginx root
```

`apps/web/dist` là SPA, cần fallback `try_files $uri $uri/ /index.html;`.

### 4.4. Widget

```bash
pnpm --filter @botflow-ai/widget build
# Kết quả: apps/widget/dist/botflow-widget.iife.js
```

Phục vụ file này qua static host/CDN. Mã nhúng khách hàng dán vào website:

```html
<script
  type="module"
  src="https://cdn.botflow.vn/botflow-widget.iife.js"
  data-chatbot-id="8ac099e3-edb4-44e0-a95b-a8f9e7f539dd"
  data-api-url="https://api.botflow.vn"
  async
></script>
```

Hoặc khởi tạo thủ công:

```html
<script src="https://cdn.botflow.vn/botflow-widget.iife.js"></script>
<script>
  window.BotFlowWidget.init({
    chatbotId: '8ac099e3-edb4-44e0-a95b-a8f9e7f539dd',
    apiUrl: 'https://api.botflow.vn',
  });
</script>
```

Yêu cầu: trong production, website nhúng phải được khai báo trong allowlist của chatbot; chatbot chưa có domain sẽ bị từ chối. Ở môi trường phát triển, allowlist rỗng vẫn được phép. `Origin`/`Referer` là tín hiệu hạn chế trình duyệt, không phải xác thực: client như cURL/Postman có thể tự giả mạo header này.

---

## 5. Reverse proxy Nginx

### 5.1. File thực tế

`infrastructure/nginx/default.conf` hiện có:

```nginx
upstream api {
    server api:3000;
}

server {
    listen 80;
    server_name _;

    root /usr/share/nginx/html;
    index index.html;

    # Serve Vue SPA
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy API requests
    location /api/ {
        proxy_pass http://api;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_cache_bypass $http_upgrade;
    }

    # SSE - disable buffering for streaming
    location /api/chat/stream {
        proxy_pass http://api;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
        chunked_transfer_encoding on;
    }
}
```

### 5.2. Vấn đề phải sửa trước khi dùng

| # | Vấn đề | Ảnh hưởng |
|---|---|---|
| 1 | `upstream api { server api:3000; }` trong khi API mặc định lắng nghe **3001** | 502 Bad Gateway |
| 2 | `location /api/chat/stream` không khớp path thật `/api/v1/chat/stream` | Request SSE rơi vào `location /api/` chung, bị Nginx đệm → stream đến chậm/không chạy |
| 3 | Comment "Serve Vue SPA" là di sản; ứng dụng là React | Không ảnh hưởng chức năng, gây nhầm lẫn |
| 4 | Không proxy `/health` | Không health check được qua Nginx |
| 5 | Không có cấu hình HTTPS, không có header bảo mật | Chưa dùng được cho production |
| 6 | Không phục vụ `botflow-widget.iife.js` | Widget phải host riêng |
| 7 | Thiếu `proxy_set_header Authorization`/`x-workspace-id` tường minh (Nginx mặc định vẫn chuyển tiếp header, nhưng nên khai báo rõ) | Không lỗi, chỉ thiếu tường minh |

### 5.3. Cấu hình đích (khuyến nghị)

Dưới đây là cấu hình **cần viết**, không phải nội dung file hiện tại. Điểm quan trọng nhất là block SSE phải đứng **trước** block `/api/` và khớp đúng path `/api/v1/chat/stream`.

```nginx
upstream botflow_api {
    server 127.0.0.1:3001;
    keepalive 32;
}

server {
    listen 80;
    server_name api.botflow.vn;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name api.botflow.vn;

    ssl_certificate     /etc/letsencrypt/live/api.botflow.vn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.botflow.vn/privkey.pem;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    client_max_body_size 8m;   # content tài liệu tối đa 200.000 ký tự

    # SSE — phải đặt TRƯỚC location /api/
    location = /api/v1/chat/stream {
        proxy_pass http://botflow_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection '';

        proxy_buffering off;        # bắt buộc: không gom dữ liệu
        proxy_cache off;
        proxy_request_buffering off;
        gzip off;                   # tránh nén làm chậm từng event
        chunked_transfer_encoding on;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location /api/ {
        proxy_pass http://botflow_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    location = /health {
        proxy_pass http://botflow_api;
        access_log off;
    }
}
```

Vì sao phải tắt buffering: API ghi từng sự kiện `event: token` xuống socket. Nếu Nginx đệm (mặc định `proxy_buffering on`, buffer 4k/8k), các sự kiện nhỏ sẽ bị giữ lại tới khi đầy buffer hoặc kết thúc stream — người dùng thấy "đứng hình" rồi cả câu trả lời hiện một lần. API đã tự set `X-Accel-Buffering: no`, nhưng vẫn nên khai báo `proxy_buffering off` ở Nginx để không phụ thuộc hành vi này.

Dashboard (static) dùng một `server` riêng với `try_files $uri $uri/ /index.html;`. Widget dùng static host/CDN riêng và cần `Access-Control-Allow-Origin` nếu phục vụ khác domain.

---

## 6. Health check và giám sát

### 6.1. Kiểm tra cơ bản

```bash
# API sống?
curl -fsS http://localhost:3001/health
# {"status":"ok","timestamp":"2026-01-15T09:35:00.000Z"}

# Hạ tầng
docker compose -f infrastructure/docker/docker-compose.yml ps
docker exec botflow_postgres pg_isready -U botflow -d botflow_ai
docker exec botflow_redis redis-cli ping
```

`GET /health` **không** kiểm tra PostgreSQL/Redis — nó chỉ xác nhận tiến trình HTTP phản hồi. Cần kiểm tra sâu thì dùng thêm các lệnh `pg_isready`/`redis-cli ping` ở trên.

### 6.2. Kiểm tra chức năng sau khi deploy

```bash
# 1. Model đã seed?
curl -s http://localhost:3001/api/v1/models -H "Authorization: Bearer $TOKEN"

# 2. Extension vector đã bật?
docker exec botflow_postgres psql -U botflow -d botflow_ai \
  -c "SELECT extname FROM pg_extension WHERE extname='vector';"

# 3. Cột embedding đã đúng kiểu?
docker exec botflow_postgres psql -U botflow -d botflow_ai \
  -c "SELECT udt_name FROM information_schema.columns
      WHERE table_name='document_chunks' AND column_name='embedding';"
# kỳ vọng: vector

# 4. Hàng đợi có worker?
docker exec botflow_redis redis-cli keys 'bull:rag-document-processing:*' | head

# 5. SSE thật sự stream?
curl -N -X POST https://api.botflow.vn/api/v1/chat/stream \
  -H 'Content-Type: application/json' \
  -H 'Origin: https://botflow.vn' \
  -d '{"chatbotId":"<id>","sessionId":"deploy-check","message":"Xin chào"}'
```

### 6.3. Log

API dùng pino (`pino-pretty` khi chạy trực tiếp). Ở production nên xuất JSON ra stdout và thu bằng journald/Docker logging/Loki. Các mốc log hữu ích:

| Log | Ý nghĩa |
|---|---|
| `[RAG] pgvector column check: ...` | Bước `ALTER ... TYPE vector` thất bại — cần xử lý ngay |
| `Missing JWT_SECRET in environment variables` | API dừng khi khởi động |
| `[BotFlow Widget] Lỗi kết nối tới API` | Log phía trình duyệt, xuất hiện trong console khách |

---

## 7. Backup và restore PostgreSQL

### 7.1. Backup

```bash
# Dump toàn bộ database (kèm extension đã tạo sẽ nằm trong dump)
docker exec -t botflow_postgres pg_dump -U botflow -d botflow_ai -Fc \
  > backup_botflow_$(date +%Y%m%d_%H%M).dump

# Chỉ dump schema
docker exec -t botflow_postgres pg_dump -U botflow -d botflow_ai -s \
  > schema_botflow_$(date +%Y%m%d).sql

# Chỉ dump dữ liệu
docker exec -t botflow_postgres pg_dump -U botflow -d botflow_ai -a -Fc \
  > data_botflow_$(date +%Y%m%d).dump
```

Lịch khuyến nghị: dump hằng ngày, giữ 14 bản; dump trước mỗi lần chạy `db:push`.

### 7.2. Restore

```bash
# Tạo database đích (rỗng)
docker exec -i botflow_postgres psql -U botflow -d postgres \
  -c "CREATE DATABASE botflow_ai_restore;"

# Restore
docker exec -i botflow_postgres pg_restore -U botflow -d botflow_ai_restore --no-owner \
  < backup_botflow_20260115_0900.dump

# Đảm bảo extension + kiểu cột vector
docker exec -i botflow_postgres psql -U botflow -d botflow_ai_restore \
  -c "CREATE EXTENSION IF NOT EXISTS vector;"
docker exec -i botflow_postgres psql -U botflow -d botflow_ai_restore \
  -c "ALTER TABLE document_chunks ALTER COLUMN embedding TYPE vector(768) USING embedding::vector;"
```

Lưu ý khi restore:

- `pg_restore` có thể bỏ qua `CREATE EXTENSION` nếu thiếu quyền; luôn chạy lại câu `CREATE EXTENSION IF NOT EXISTS vector` sau restore.
- Nếu dump được restore lên image **không** có pgvector, cột `embedding` sẽ thất bại hoặc thành `text` — khi đó phải `ALTER` lại như trên.
- Kiểm tra sau restore: `SELECT count(*) FROM document_chunks WHERE embedding IS NOT NULL;` phải khớp với trước khi backup.

### 7.3. Redis

BullMQ lưu job trong Redis. Image `redis:7-alpine` với volume `redisdata` **không** bật AOF/RDB mặc định theo cấu hình trong compose, nên job đang chờ có thể mất khi container restart. Điều này chấp nhận được vì job nạp tài liệu có thể nạp lại, nhưng cần biết khi vận hành. Muốn bền vững hơn: bật `appendonly yes` và backup `dump.rdb`/`appendonly.aof` định kỳ.

---

## 8. Checklist trước khi lên production

### 8.1. Bảo mật

- [ ] **Rotate `GEMINI_API_KEY`**: key đang dùng khi phát triển phải bị thu hồi và thay bằng key production riêng (không dùng chung với dev).
- [ ] **Đổi `JWT_SECRET`** sang chuỗi ngẫu nhiên >= 64 ký tự; không dùng `botflow-dev-secret-change-in-prod` hay `change-me-in-production`. Đổi secret sẽ vô hiệu toàn bộ token cũ (mọi người phải đăng nhập lại).
- [ ] Đặt `NODE_ENV=production` để bật allowlist CORS thật và tắt bypass domain `localhost`.
- [ ] Đặt `CORS_ORIGIN` chính xác danh sách domain thật của dashboard.
- [x] Rate limit gửi tin widget: tối đa 15 request/phút/IP, dùng Redis chung giữa các API instance.
- [ ] Cấu hình `TRUST_PROXY` với đúng IP/CIDR reverse proxy để rate limit dùng IP client; không tin cậy proxy/header do người dùng kiểm soát.
- [ ] Nếu cần chống bot không trình duyệt, bổ sung CAPTCHA hoặc cơ chế xác thực widget; `Origin`/`Referer` có thể bị giả mạo bằng cURL/Postman.
- [ ] **Bật HTTPS** (TLS 1.2+) và redirect HTTP → HTTPS; API và widget đều phải chạy HTTPS để tránh mixed content.
- [ ] Thêm header bảo mật: HSTS, `X-Content-Type-Options`, `Referrer-Policy`, CSP cho dashboard.
- [ ] Không mở cổng 5432/6379 ra Internet; đặt mật khẩu mạnh cho PostgreSQL và Redis, giới hạn firewall.
- [ ] Rà soát allowlist domain của từng chatbot; xoá domain test.
- [ ] Xác nhận không có `.env` trong image/artifact deploy.

### 8.2. Dữ liệu

- [ ] Chạy `db:push` **trước** khi start API, trên database mới hoặc đã backup.
- [ ] Chạy `db:setup:models` để `GET /api/v1/models` trả về ít nhất một model.
- [ ] Kiểm tra `SELECT extname FROM pg_extension WHERE extname='vector';` trả về `vector`.
- [ ] Kiểm tra `udt_name` của `document_chunks.embedding` là `vector` (sau khi API khởi động lần đầu).
- [ ] Lên lịch backup `pg_dump` tự động và thử restore trên môi trường staging.
- [ ] Cân nhắc thêm index vector trước khi dữ liệu lớn:
  `CREATE INDEX idx_chunks_embedding ON document_chunks USING hnsw (embedding vector_cosine_ops);`

### 8.3. Vận hành

- [ ] Process manager tự restart API khi crash (systemd/PM2/Docker `restart: unless-stopped`).
- [ ] Log được thu thập và có cảnh báo cho dòng `[RAG] pgvector column check`.
- [ ] Health check `/health` được cấu hình ở load balancer (kèm kiểm tra `pg_isready`/`redis-cli ping` nếu cần).
- [ ] Nếu chạy nhiều instance API: tách worker ra tiến trình riêng trước, vì hiện worker chạy trong tiến trình API.
- [ ] `VITE_API_URL` / `VITE_WIDGET_URL` đã trỏ domain production **và** web đã được build lại sau khi đổi.
- [ ] File `botflow-widget.iife.js` đã được phục vụ với `Content-Type: application/javascript` và cache hợp lý.
- [ ] Timeout của reverse proxy cho SSE >= 300s (`proxy_read_timeout`) và `proxy_buffering off` đã bật.
- [ ] Đã kiểm tra end-to-end: đăng ký → tạo chatbot → nạp tài liệu → tài liệu `ready` → chat có citations → nhúng widget trên domain thật.

### 8.4. Những gì repo còn thiếu (phải làm thêm ngoài repo)

| Hạng mục | Trạng thái |
|---|---|
| Dockerfile cho api/web/widget | Chưa có |
| CI/CD (build, test, deploy) | Chưa có |
| Test tự động | Chưa có (chỉ script thủ công `apps/api/test-e2e.ts`) |
| Migration có version | Chưa có (`drizzle/meta/_journal.json` rỗng) |
| Rate limiting | Đã có cho các endpoint gửi tin widget; cấu hình Redis và proxy ở mục 8.1 |
| Enforce quota token (`monthly_token_limit`) | Chưa có |
| Metric/tracing | Chưa có |
| Cấu hình Nginx đúng path SSE + HTTPS | File mẫu hiện tại cần sửa (mục 5.2) |
