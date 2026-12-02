export function formatDocumentProcessingError(error: unknown): string {
  const message =
    error instanceof Error ? error.message : 'Lỗi xử lý tài liệu không xác định';
  const geminiStatus = /^Gemini embedding error \((\d{3})\):/.exec(message)?.[1];

  if (geminiStatus === '429') {
    return 'Gemini đã hết hạn mức embedding (HTTP 429). Kiểm tra quota/billing hoặc chờ quota được cấp lại rồi nạp lại tài liệu.';
  }
  if (geminiStatus === '503') {
    return 'Gemini embedding tạm thời không khả dụng (HTTP 503). Hãy thử nạp lại tài liệu sau.';
  }
  if (/^Website trả về HTTP 403\b/.test(message)) {
    return 'Website từ chối crawler (HTTP 403). Website có thể chặn truy cập tự động; hãy dùng URL công khai khác hoặc nạp nội dung dạng text.';
  }

  return message.slice(0, 1000);
}
