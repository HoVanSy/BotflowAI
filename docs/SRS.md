# Software Requirements Specification (SRS)

## 1. Giới thiệu

### 1.1 Mục đích
Tài liệu này mô tả yêu cầu phần mềm cho hệ thống **BotFlow AI** – nền tảng xây dựng và quản lý chatbot AI tự động hóa quy trình kinh doanh.

### 1.2 Phạm vi
- Quản lý workflow chatbot trực quan (drag & drop)
- Tích hợp các LLM (GPT, Gemini, Claude)
- Phân tích hội thoại và báo cáo thống kê
- Multi-tenant hỗ trợ nhiều tổ chức

### 1.3 Định nghĩa & Từ viết tắt
| Thuật ngữ | Giải thích |
|-----------|-----------|
| LLM | Large Language Model |
| Flow | Luồng xử lý hội thoại |
| Node | Bước xử lý đơn trong Flow |
| Webhook | Endpoint nhận sự kiện từ bên ngoài |

---

## 2. Yêu cầu chức năng

### 2.1 Quản lý người dùng
- FR-01: Đăng ký / đăng nhập bằng email & OAuth (Google, GitHub)
- FR-02: Phân quyền theo vai trò: Admin, Editor, Viewer
- FR-03: Quản lý tổ chức (workspace) và thành viên

### 2.2 Thiết kế Chatbot Flow
- FR-04: Kéo thả node tạo workflow trực quan
- FR-05: Các loại node: Message, Condition, API Call, AI Response, Delay, Webhook
- FR-06: Lưu / xuất / nhập flow dưới dạng JSON

### 2.3 Tích hợp AI
- FR-07: Kết nối OpenAI GPT-4, Google Gemini, Anthropic Claude
- FR-08: Cấu hình system prompt, temperature, max tokens
- FR-09: Lưu lịch sử hội thoại theo session

### 2.4 Triển khai & Kênh
- FR-10: Deploy bot lên Website Widget, Telegram, Zalo OA
- FR-11: Webhook nhận tin nhắn từ kênh ngoài
- FR-12: Thống kê lượt tương tác theo kênh

### 2.5 Báo cáo & Analytics
- FR-13: Dashboard tổng quan: sessions, messages, resolution rate
- FR-14: Lịch sử hội thoại chi tiết có thể tìm kiếm
- FR-15: Xuất báo cáo CSV/Excel

---

## 3. Yêu cầu phi chức năng

| ID | Yêu cầu |
|----|---------|
| NFR-01 | Thời gian phản hồi API < 500ms (p95) |
| NFR-02 | Uptime ≥ 99.9% |
| NFR-03 | Mã hóa dữ liệu TLS 1.3 |
| NFR-04 | Hỗ trợ 10,000 người dùng đồng thời |
| NFR-05 | GDPR compliant |

---

## 4. Giới hạn hệ thống
- Phụ thuộc vào quota API của nhà cung cấp LLM
- Thời gian streaming phụ thuộc độ trễ mạng người dùng
