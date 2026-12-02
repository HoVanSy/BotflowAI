# SRS — Đặc tả yêu cầu phần mềm BotFlow AI

| Mục | Giá trị |
|---|---|
| Phiên bản tài liệu | 2.0 |
| Phạm vi | Monorepo `botflow-ai` (API Fastify + Dashboard React + Widget TypeScript) |
| Căn cứ | Mã nguồn hiện tại trong `apps/api`, `apps/web`, `apps/widget`, `apps/api/src/db/schema.ts` |
| Ngôn ngữ | Tiếng Việt |

Tài liệu này mô tả **sản phẩm đang có trong repo**: một chatbot RAG (Retrieval-Augmented Generation) trả lời dựa trên tài liệu văn bản do người dùng nạp, nhúng được vào website qua widget. Mọi yêu cầu đều ghi rõ phạm vi triển khai:

- **[Đã có]** — hành vi đã được cài đặt và có thể kiểm chứng trong code.
- **[Một phần]** — đã có một phần, phần còn lại liệt kê kèm.
- **[Sau]** — chưa có trong code, thuộc giai đoạn sau.

---

## 1. Mục tiêu sản phẩm

1. Cho phép một doanh nghiệp tạo chatbot trả lời khách hàng dựa trên chính tài liệu nội bộ (FAQ, bảng giá, quy trình) thay vì câu trả lời chung.
2. Rút ngắn thời gian triển khai: từ đăng ký tài khoản đến khi có widget chạy trên website trong vài phút.
3. Giữ chi phí và độ phức tạp thấp: một API, một dashboard, một widget, một nhà cung cấp LLM (Google Gemini).
4. Không yêu cầu hạ tầng nặng: PostgreSQL có `pgvector` + Redis + một tiến trình Node.

### 1.1. Ngoài phạm vi

- Trình thiết kế luồng hội thoại kéo–thả (flow editor) và engine thực thi luồng.
- Kênh nhắn tin ngoài web (Telegram, Zalo OA, Facebook Messenger), webhook inbound.
- Billing, thanh toán, quản lý gói cước ở mức nghiệp vụ.
- Đa ngôn ngữ giao diện (hiện chỉ tiếng Việt).

---

## 2. Tác nhân

| Tác nhân | Mô tả | Cách xác thực |
|---|---|---|
| Khách (visitor) | Người dùng cuối chat qua widget trên website khách hàng | Không cần đăng nhập; định danh bằng `sessionId` (visitor id lưu localStorage) |
| Thành viên workspace (`member`) | Xem chatbot, knowledge base, tài liệu; chạy thử tìm kiếm | JWT + là thành viên workspace |
| Quản trị workspace (`admin`) | Thêm toàn bộ quyền của `member` + tạo/sửa/xoá chatbot, knowledge base, nạp tài liệu, quản lý domain | JWT + role `admin` |
| Chủ workspace (`owner`) | Toàn quyền trong workspace; là role được gán khi đăng ký hoặc tạo workspace | JWT + role `owner` |
| Hệ thống | Worker xử lý tài liệu, gọi Gemini, ghi usage log | Nội bộ tiến trình API |

Ghi chú: hiện **chưa có** API mời/xoá thành viên hay đổi role. Role chỉ được gán tự động (`owner`) khi đăng ký hoặc tạo workspace; các role khác chỉ có thể xuất hiện nếu ghi trực tiếp vào DB.

---

## 3. Yêu cầu chức năng

### 3.1. Nhóm FR-A: Xác thực và tài khoản

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-A1 | Hệ thống cho phép đăng ký bằng `email`, `password` (tối thiểu 8 ký tự), `fullName`, tuỳ chọn `workspaceName`. Email được chuẩn hoá về chữ thường và phải là duy nhất. | [Đã có] |
| FR-A2 | Khi đăng ký thành công, hệ thống tạo đồng thời một workspace (mặc định `"<fullName>'s Workspace"` nếu không truyền tên), slug sinh tự động, và gán user vào workspace đó với role `owner`. Toàn bộ nằm trong một transaction. | [Đã có] |
| FR-A3 | Đăng ký trả về HTTP 201 kèm `accessToken`, `user`, `defaultWorkspace`. | [Đã có] |
| FR-A4 | Đăng nhập bằng email + mật khẩu, trả về `accessToken` và `user`. Sai thông tin trả HTTP 401. | [Đã có] |
| FR-A5 | Mật khẩu được băm bằng `crypto.scryptSync` với salt ngẫu nhiên 16 byte, lưu dạng `salt:hash`; so sánh bằng `timingSafeEqual`. | [Đã có] |
| FR-A6 | Token JWT chứa `sub` (user id) và `email`, có hạn theo `JWT_EXPIRES_IN` (mặc định `7d`). Thiếu `JWT_SECRET` thì API không khởi động. | [Đã có] |
| FR-A7 | `GET /auth/me` trả thông tin user hiện tại từ token. | [Đã có] |
| FR-A8 | Xác thực email, quên/đổi mật khẩu, đăng nhập OAuth (Google, GitHub). | [Sau] |
| FR-A9 | Refresh token, thu hồi token, đăng xuất phía server (hiện đăng xuất chỉ xoá token ở localStorage). | [Sau] |
| FR-A10 | Giới hạn số lần đăng nhập sai (rate limit / lockout). | [Sau] |

### 3.2. Nhóm FR-W: Workspace và phân quyền

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-W1 | Người dùng đã đăng nhập tạo được workspace mới; người tạo trở thành `owner`. | [Đã có] |
| FR-W2 | Liệt kê các workspace mà user là thành viên, kèm `role` của user trong từng workspace. | [Đã có] |
| FR-W3 | Mọi API nghiệp vụ (trừ auth và chat công khai) yêu cầu JWT hợp lệ; thiếu/sai token trả 401. | [Đã có] |
| FR-W4 | Xác định workspace của request theo thứ tự: query `workspaceId` → header `x-workspace-id` → workspace đầu tiên của user. | [Đã có] |
| FR-W5 | Kiểm tra quyền theo workspace: user phải là thành viên; thao tác ghi yêu cầu role `owner` hoặc `admin`; thao tác đọc chấp nhận cả `member`. | [Đã có] |
| FR-W6 | Mời thành viên qua email, xoá thành viên, đổi role, chuyển quyền owner. | [Sau] |
| FR-W7 | Cập nhật/xoá workspace, đổi slug, đổi plan. | [Sau] |
| FR-W8 | Áp dụng `plan` và `monthly_token_limit` để chặn khi vượt hạn mức. Cột đã có trong DB nhưng chưa được kiểm tra ở bất kỳ luồng nào. | [Sau] |

### 3.3. Nhóm FR-B: Quản lý chatbot

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-B1 | Tạo chatbot trong workspace với `name` bắt buộc; các trường tuỳ chọn: `description`, `systemPrompt`, `modelName`, `temperature` (0–2), `maxTokens` (64–8192), `widgetConfig`. | [Đã có] |
| FR-B2 | Nếu không truyền, hệ thống dùng mặc định: system prompt tiếng Việt ("Bạn là trợ lý AI hữu ích…"), `modelName = gemini-4-hydrogen`, `temperature = 0.3`, `maxTokens = 1024`, `widgetConfig = {}`. | [Đã có] |
| FR-B3 | Liệt kê chatbot theo workspace, sắp xếp mới nhất trước. | [Đã có] |
| FR-B4 | Lấy chi tiết chatbot theo id, có kiểm tra chatbot thuộc đúng workspace. | [Đã có] |
| FR-B5 | Cập nhật từng phần (PATCH): chỉ trường được gửi mới thay đổi; `widgetConfig` được **merge** với giá trị cũ, không ghi đè toàn bộ. | [Đã có] |
| FR-B6 | Xoá chatbot; xoá cascade sang domain, knowledge base, document, chunk, conversation, message. | [Đã có] |
| FR-B7 | Cấu hình `systemPrompt`, `temperature`, `maxTokens` phải được dùng thực tế khi gọi Gemini. | [Đã có] |
| FR-B8 | Đổi trạng thái chatbot (`active`/`inactive`/`training`). Cột `status` tồn tại và được kiểm tra khi chat (`active` mới cho chat), nhưng **không có API nào cho phép đổi giá trị này**. | [Một phần] |
| FR-B9 | Cấu hình giao diện widget (`themeColor`, `position`, `welcomeMessage`, `placeholder`, `botTitle`, `showBranding`) qua API. | [Đã có] |
| FR-B10 | Form cấu hình giao diện widget trên dashboard. | [Sau] |
| FR-B11 | Nhân bản chatbot, import/export cấu hình chatbot. | [Sau] |

### 3.4. Nhóm FR-D: Domain allowlist

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-D1 | Thêm domain được phép nhúng widget cho từng chatbot; domain được chuẩn hoá về hostname (bỏ protocol, path, port, dấu chấm đầu/cuối). | [Đã có] |
| FR-D2 | Domain không hợp lệ (rỗng hoặc không chứa dấu chấm) bị từ chối với lỗi 400. | [Đã có] |
| FR-D3 | Cặp `(chatbotId, domain)` là duy nhất; thêm trùng trả lại bản ghi đã có thay vì báo lỗi. | [Đã có] |
| FR-D4 | Xoá domain khỏi allowlist; xoá domain không tồn tại trả 404. | [Đã có] |
| FR-D5 | Trong production, mọi endpoint công khai của widget phải có `Origin` hoặc `Referer` khớp hostname/subdomain trong allowlist; thiếu domain hoặc header hợp lệ trả 403. | [Đã có] |
| FR-D6 | Allowlist rỗng chỉ được phép ở môi trường phát triển; production từ chối request widget. | [Đã có] |
| FR-D7 | Ở môi trường không phải `production`, hostname `localhost`/`127.0.0.1` được bỏ qua kiểm tra allowlist để tiện phát triển. | [Đã có] |
| FR-D8 | Hỗ trợ wildcard kiểu `*.example.com`, nhiều domain mỗi dòng, giới hạn theo plan. Hiện chỉ hỗ trợ khớp chính xác + subdomain. | [Sau] |

### 3.5. Nhóm FR-K: Tri thức và nạp tài liệu

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-K1 | Tạo knowledge base thuộc một chatbot trong workspace; tên bắt buộc, tối đa 255 ký tự. | [Đã có] |
| FR-K2 | Liệt kê knowledge base theo workspace, có thể lọc theo `chatbotId`. | [Đã có] |
| FR-K3 | Nạp tài liệu dạng text: nhận `filename` và `content` (tối đa 200.000 ký tự), lưu vào `documents` với `status = pending`, đẩy job vào BullMQ và trả HTTP 202 ngay. | [Đã có] |
| FR-K4 | Nội dung tài liệu được chuẩn hoá (gộp xuống dòng, bỏ dòng trống thừa) và chia chunk 800 ký tự với overlap 120 ký tự, ưu tiên cắt tại ranh giới đoạn/dòng/câu. | [Đã có] |
| FR-K5 | Mỗi chunk được embedding bằng Gemini `gemini-embedding-001` với `outputDimensionality = 768`, `taskType = RETRIEVAL_DOCUMENT`. | [Đã có] |
| FR-K6 | Worker cập nhật trạng thái tài liệu: `pending` → `processing` → `ready`, hoặc `error` nếu thất bại. Job được thử lại tối đa 3 lần với backoff exponential 2 giây. | [Đã có] |
| FR-K7 | Ghi lại token ước lượng của lần embedding vào `usage_logs`. | [Đã có] |
| FR-K8 | Liệt kê tài liệu theo workspace hoặc theo knowledge base, kèm trạng thái để dashboard hiển thị tiến độ. | [Đã có] |
| FR-K9 | Dashboard đọc file text phía client (`.txt`, `.md`, `.csv`, `.json`) rồi gửi nội dung lên API. | [Đã có] |
| FR-K10 | Crawl URL/sitemap HTML công khai, cùng origin; giới hạn 50 trang/job và chặn địa chỉ IP không công khai. | [Đã có, giới hạn] |
| FR-K11 | Xoá tài liệu, xoá knowledge base, retry tài liệu lỗi, thay thế nội dung tài liệu đã nạp. | [Sau] |
| FR-K12 | Báo lý do xử lý thất bại đã chuẩn hoá cạnh trạng thái `error` để người dùng biết hướng xử lý. | [Đã có] |

### 3.6. Nhóm FR-R: Truy xuất và trả lời (RAG)

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-R1 | Tìm kiếm ngữ nghĩa trong phạm vi một chatbot: embedding câu hỏi bằng `taskType = RETRIEVAL_QUERY`, xếp hạng theo cosine distance (`<=>` của pgvector), trả tối đa `limit` chunk (mặc định 5, tối đa 20). | [Đã có] |
| FR-R2 | Kết quả tìm kiếm trả về `chunkId`, `documentId`, `filename`, `chunkIndex`, `content`, `distance`, `similarity` (làm tròn 4 chữ số, `similarity = max(0, 1 − distance)`). | [Đã có] |
| FR-R3 | Khi trả lời, hệ thống ghép system prompt của chatbot + quy tắc trả lời + khối tài liệu tham khảo có đánh số nguồn và độ tương đồng. | [Đã có] |
| FR-R4 | Nếu không tìm thấy chunk nào, chèn ghi chú "Không tìm thấy tài liệu tham chiếu phù hợp." và yêu cầu model nói rõ khi tài liệu chưa đề cập. | [Đã có] |
| FR-R5 | Lịch sử hội thoại gần nhất (8 tin nhắn cuối, chỉ role `user`/`assistant`) được gửi kèm để giữ ngữ cảnh. | [Đã có] |
| FR-R6 | Ngưỡng tương đồng tối thiểu để loại chunk nhiễu; hiện mọi chunk top-k đều được đưa vào ngữ cảnh. | [Sau] |
| FR-R7 | Reranking, hybrid search (BM25 + vector), truy vấn nhiều bước (multi-hop). | [Sau] |
| FR-R8 | Index vector (HNSW/IVFFlat). Hiện tìm kiếm quét tuần tự trên toàn bộ chunk của chatbot. | [Sau] |

### 3.7. Nhóm FR-C: Chat streaming

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-C1 | Endpoint chat công khai (không cần JWT) nhận `chatbotId`, `sessionId` (mặc định `default-session`), `message` (1–8000 ký tự). | [Đã có] |
| FR-C2 | Phản hồi là SSE, đẩy dần từng đoạn text cho client (`event: token`). | [Đã có] |
| FR-C3 | Kết thúc stream bằng `event: done` kèm `conversationId`, `messageId`, `responseTimeMs`, `tokensUsed`, `citations[]`. | [Đã có] |
| FR-C4 | Lỗi trong quá trình stream được gửi bằng `event: error` kèm `message`, không đóng kết nối đột ngột. | [Đã có] |
| FR-C5 | Hội thoại được tạo hoặc tái sử dụng theo cặp `(chatbotId, visitorId)`; visitor id chính là `sessionId` client gửi lên. | [Đã có] |
| FR-C6 | Tin nhắn của user và assistant đều được lưu vào bảng `messages` kèm token ước lượng. | [Đã có] |
| FR-C7 | Mỗi lượt chat ghi một bản ghi `usage_logs` với `workspaceId`, `chatbotId`, `conversationId`, `model`, `tokensUsed`. | [Đã có] |
| FR-C8 | Chatbot không tồn tại → lỗi `Chatbot not found`; chatbot không ở trạng thái `active` → lỗi `Chatbot is not active`; domain không được phép → lỗi 403 (đều gửi qua `event: error`). | [Đã có] |
| FR-C9 | Gặp lỗi tạm thời từ Gemini (503/429), hệ thống thử lại tối đa 3 lần trước khi báo lỗi thân thiện. | [Đã có] |
| FR-C10 | Suy luận của model (phần `thought`) bị loại khỏi nội dung trả về người dùng. | [Đã có] |
| FR-C11 | Huỷ giữa stream khi client ngắt kết nối (hiện chỉ dừng khi Google đóng stream hoặc lỗi). | [Sau] |
| FR-C12 | Rate limiting theo IP/chatbot và giới hạn độ dài hội thoại theo plan. | [Sau] |
| FR-C13 | REST chat đồng bộ qua API key `bf_live_...` cho ứng dụng mobile/backend tùy chỉnh; chỉ Edition/Premium, không bao gồm connector Zalo/Facebook. | [Đã có] |

### 3.8. Nhóm FR-G: Widget nhúng

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-G1 | Widget tự khởi tạo khi được nhúng bằng thẻ `<script>` có `data-chatbot-id` và (tuỳ chọn) `data-api-url`. | [Đã có] |
| FR-G2 | Widget cũng expose `window.BotFlowWidget.init({ chatbotId, apiUrl })` để khởi tạo thủ công. | [Đã có] |
| FR-G3 | Toàn bộ UI nằm trong Shadow DOM, không xung đột CSS với website chủ. | [Đã có] |
| FR-G4 | Widget tải cấu hình từ `GET /api/v1/chat/widget-config/:chatbotId`; nếu lỗi thì dùng cấu hình mặc định và vẫn hiển thị. | [Đã có] |
| FR-G5 | Visitor id được sinh bằng `crypto.randomUUID()` và lưu ở `localStorage` với key `botflow_visitor_<chatbotId>`. | [Đã có] |
| FR-G6 | Hiển thị trạng thái "Đang suy nghĩ..." khi chờ token đầu tiên và danh sách nguồn sau khi có `done`. | [Đã có] |
| FR-G7 | Chống XSS: nội dung model trả về được gán bằng `textContent`, không dùng `innerHTML`. | [Đã có] |
| FR-G8 | Giao diện tiếng Anh/đa ngôn ngữ, đính kèm file, hiển thị lịch sử khi mở lại trang. | [Sau] |

### 3.9. Nhóm FR-U: Dashboard quản trị

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-U1 | Trang đăng nhập/đăng ký dùng chung một form, chuyển chế độ bằng tab. | [Đã có] |
| FR-U2 | Sau đăng nhập, token và workspace đang chọn được lưu localStorage; mọi request tự gắn `Authorization` và `x-workspace-id`. | [Đã có] |
| FR-U3 | Chuyển workspace bằng select ở sidebar; danh sách chatbot tải lại theo workspace. | [Đã có] |
| FR-U4 | Danh sách chatbot dạng card, có nút tạo mới (modal) và nút xem mã nhúng. | [Đã có] |
| FR-U5 | Trang chi tiết chatbot có 3 tab: dữ liệu RAG, cấu hình AI, domain allowlist; kèm khung test chat streaming bên phải. | [Đã có] |
| FR-U6 | Tab dữ liệu RAG: nạp tài liệu bằng cách dán text hoặc chọn file text, hiển thị danh sách tài liệu và tự làm mới mỗi 3 giây khi còn tài liệu `pending`/`processing`. | [Đã có] |
| FR-U7 | Tab cấu hình AI: sửa tên, mô tả, system prompt, model, temperature. | [Đã có] |
| FR-U8 | Tab domain allowlist: thêm/xoá domain. | [Đã có] |
| FR-U9 | Trang analytics, quản lý thành viên, quản lý hội thoại, cài đặt tài khoản. | [Sau] |
| FR-U10 | Chọn workspace mặc định, tạo workspace từ UI. API đã hỗ trợ `POST /workspaces` nhưng dashboard chưa có form. | [Một phần] |

### 3.10. Nhóm FR-M: Danh mục model

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| FR-M1 | `GET /models` trả danh sách model đang bật (`is_active = true`), sắp xếp theo `displayName`. | [Đã có] |
| FR-M2 | Script `db:setup:models` tạo bảng `ai_models` nếu chưa có và seed model mặc định `gemini-4-hydrogen`. | [Đã có] |
| FR-M3 | Quản lý model qua UI (thêm/tắt model, đặt model mặc định theo workspace). | [Sau] |
| FR-M4 | Hỗ trợ nhiều nhà cung cấp LLM (OpenAI, Anthropic) — hiện chỉ có Gemini. | [Sau] |

---

## 4. Yêu cầu phi chức năng

### 4.1. Hiệu năng

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| NFR-P1 | Token đầu tiên của câu trả lời được đẩy về client ngay khi Gemini trả chunk đầu tiên; API không chờ toàn bộ câu trả lời. | [Đã có] |
| NFR-P2 | Nạp tài liệu không chặn request: API trả 202 sau khi đẩy job vào BullMQ, embedding chạy nền với concurrency 2. | [Đã có] |
| NFR-P3 | Tìm kiếm vector hiện không có index, chi phí tăng tuyến tính theo số chunk của chatbot; cần chấp nhận ở quy mô nhỏ và bổ sung index khi dữ liệu lớn. | [Đã có, có giới hạn] |
| NFR-P4 | Embedding được gọi tuần tự từng chunk (không batch song song), nên tài liệu lớn mất nhiều thời gian. | [Đã có, có giới hạn] |
| NFR-P5 | Phân trang cho các API danh sách khi số bản ghi lớn. Hiện tất cả API danh sách trả toàn bộ. | [Sau] |

### 4.2. Bảo mật

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| NFR-S1 | Mật khẩu không bao giờ lưu dạng thô; dùng scrypt + salt riêng cho từng user. | [Đã có] |
| NFR-S2 | JWT bắt buộc có hạn (`expiresIn`), ký bằng `JWT_SECRET` từ biến môi trường; API từ chối khởi động nếu thiếu secret. | [Đã có] |
| NFR-S3 | Mọi truy vấn dữ liệu nghiệp vụ đều bị giới hạn theo workspace của user (kiểm tra qua `requireWorkspaceRole`), tránh truy cập chéo workspace. | [Đã có] |
| NFR-S4 | CORS kiểm tra `CORS_ORIGIN` cho dashboard; endpoint công khai của widget cho phép preflight nhưng xác thực origin theo allowlist riêng của chatbot. | [Đã có] |
| NFR-S5 | Mọi endpoint công khai của widget đều kiểm tra domain allowlist ở production. | [Đã có] |
| NFR-S6 | Rate limit 15 request gửi tin/phút/IP trên `/chat/stream` và `/chat/visitor-message`, lưu trạng thái trong Redis. | [Đã có] |
| NFR-S7 | API key của Gemini chỉ nằm ở server, không lộ xuống client. | [Đã có] |
| NFR-S8 | Mã hoá API key theo workspace trong DB (hiện dùng biến môi trường toàn cục). | [Sau] |
| NFR-S9 | Header bảo mật (HSTS, CSP, X-Frame-Options) và HTTPS bắt buộc ở production — phải cấu hình ở reverse proxy, repo chưa có. | [Sau] |

### 4.3. Độ tin cậy

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| NFR-R1 | Job nạp tài liệu được retry 3 lần với backoff exponential; job hoàn thành/thất bại được giữ 200 bản ghi gần nhất trong Redis. | [Đã có] |
| NFR-R2 | Trạng thái tài liệu phản ánh đúng kết quả xử lý (`ready`/`error`) để người dùng biết cần nạp lại. | [Đã có] |
| NFR-R3 | Gọi Gemini khi gặp 503/429 được retry tối đa 3 lần với delay tăng dần. | [Đã có] |
| NFR-R4 | Ghi chunk + cập nhật trạng thái tài liệu nằm trong một transaction; lỗi giữa chừng không để lại chunk dở dang. | [Đã có] |
| NFR-R5 | Không có cơ chế retry do người dùng chủ động cho tài liệu lỗi. | [Sau] |
| NFR-R6 | Health check `GET /health` trả `{status:'ok', timestamp}` để load balancer/giám sát dùng. Chưa kiểm tra kết nối DB/Redis. | [Một phần] |

### 4.4. Khả năng bảo trì

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| NFR-M1 | Toàn bộ API dùng TypeScript strict, ESM, import nội bộ có đuôi `.js`. | [Đã có] |
| NFR-M2 | Mỗi module backend tách `*.routes.ts` (validate + phân quyền) và `*.service.ts` (truy vấn DB). | [Đã có] |
| NFR-M3 | Schema DB khai báo tập trung tại `apps/api/src/db/schema.ts`. | [Đã có] |
| NFR-M4 | Test tự động (unit/integration) và CI. Hiện chỉ có script thủ công `apps/api/test-e2e.ts`. | [Sau] |
| NFR-M5 | Migration có version. Hiện dùng `drizzle-kit push`, thư mục `drizzle/meta/_journal.json` rỗng. | [Sau] |

### 4.5. Khả năng mở rộng và vận hành

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| NFR-O1 | API không giữ state trong bộ nhớ cho nghiệp vụ (session nằm ở client + DB), có thể chạy nhiều instance sau khi tách worker. | [Một phần] |
| NFR-O2 | Worker hiện chạy trong cùng tiến trình API (`startRagWorker()` gọi lúc khởi động), nên scale API sẽ nhân bản worker. | [Đã có, cần tách] |
| NFR-O3 | Log có cấu trúc qua pino, có `requestId` mặc định của Fastify. | [Đã có] |
| NFR-O4 | Metric, tracing, dashboard vận hành. | [Sau] |

### 4.6. Tương thích và trải nghiệm

| Mã | Yêu cầu | Phạm vi |
|---|---|---|
| NFR-C1 | Dashboard chạy trên trình duyệt hiện đại (ES2022, `dvh`, Shadow DOM). | [Đã có] |
| NFR-C2 | Dashboard responsive: sidebar thành drawer dưới 768px, layout 2 cột từ 840px. | [Đã có] |
| NFR-C3 | Widget không phụ thuộc framework và không ghi đè CSS của trang chủ. | [Đã có] |
| NFR-C4 | Dashboard có nhãn ARIA, `role`, `aria-live` cho vùng chat và hỗ trợ `prefers-reduced-motion`. | [Đã có] |
| NFR-C5 | Giao diện tiếng Việt là mặc định duy nhất; chưa có i18n. | [Sau] |
| NFR-C6 | Tài liệu dự án đồng bộ với code, viết bằng tiếng Việt. | [Đã có] |

---

## 5. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| BR-1 | Email là duy nhất toàn hệ thống; đăng ký trùng trả 409. |
| BR-2 | Mỗi user đăng ký mới luôn có ít nhất một workspace (owner). |
| BR-3 | Slug workspace là duy nhất, sinh từ tên + 6 ký tự hex ngẫu nhiên. |
| BR-4 | Knowledge base và document luôn thuộc đúng một chatbot; chatbot thuộc đúng một workspace. |
| BR-5 | Chunk thuộc cả `document` và `chatbot` để tìm kiếm nhanh theo chatbot mà không cần join 3 bảng. |
| BR-6 | `temperature` nhận giá trị 0–2 (theo zod) và được truyền nguyên giá trị sang Gemini; UI chỉ cho chọn 0–1. |
| BR-7 | `maxTokens` nhận 64–8192; giá trị mặc định khi chat nếu null là 4096, khi tạo chatbot là 1024. |
| BR-8 | `sessionId` của widget chính là `visitorId` trong bảng `conversations`; một visitor chỉ có một hội thoại đang mở cho mỗi chatbot. |
| BR-9 | Nạp lại nội dung cho cùng một document sẽ xoá toàn bộ chunk cũ trước khi ghi chunk mới (idempotent theo document). |
| BR-10 | Nếu chatbot chưa có knowledge base, dashboard tự tạo một KB tên `Knowledge Base - <tên chatbot>` trước khi nạp tài liệu đầu tiên. |

---

## 6. Tiêu chí chấp nhận (mức hệ thống)

| Mã | Tiêu chí | Cách kiểm chứng |
|---|---|---|
| AC-1 | Đăng ký → nhận token → gọi `GET /auth/me` thành công. | `POST /api/v1/auth/register` rồi `GET /api/v1/auth/me` |
| AC-2 | Tạo chatbot → nạp một tài liệu text → tài liệu chuyển `ready` trong vài giây. | `POST /chatbots`, `POST /knowledge/documents/text`, poll `GET /knowledge/documents` |
| AC-3 | Hỏi một câu có trong tài liệu → nhận câu trả lời streaming và citations chứa tên tài liệu. | `POST /api/v1/chat/stream` |
| AC-4 | Nhúng widget vào trang HTML khác origin nhưng đúng allowlist → chat được; sai origin → nhận lỗi 403/`event: error`. | Trang demo `apps/widget/index.html` |
| AC-5 | User của workspace A không đọc được chatbot của workspace B (404/403). | Gọi API với `workspaceId` của workspace khác |
| AC-6 | `pnpm --filter @botflow-ai/api db:push` áp schema thành công trên PostgreSQL có pgvector. | Chạy lệnh, kiểm tra bảng |
