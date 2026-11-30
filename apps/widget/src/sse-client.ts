export interface CitationItem {
  documentId: string;
  filename: string;
  similarity: number;
}

export interface StreamDonePayload {
  conversationId: string;
  messageId: string;
  responseTimeMs: number;
  tokensUsed: number;
  citations?: CitationItem[];
  handoff?: boolean;
  handoffStatus?: 'waiting_human' | 'human';
}

export async function streamChatMessage(params: {
  apiUrl: string;
  chatbotId: string;
  sessionId: string;
  message: string;
  onToken: (text: string) => void;
  onDone: (meta: StreamDonePayload) => void;
  onError: (message: string) => void;
}) {
  const endpoint = `${params.apiUrl.replace(/\/+$/, '')}/api/v1/chat/stream`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chatbotId: params.chatbotId,
      sessionId: params.sessionId,
      message: params.message,
    }),
  });

  if (!response.ok || !response.body) {
    params.onError(`Không thể kết nối máy chủ (${response.status})`);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = 'message';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        currentEvent = 'message';
        continue;
      }

      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
        continue;
      }

      if (line.startsWith('data:')) {
        const jsonText = line.slice(5).trim();
        try {
          const payload = JSON.parse(jsonText);
          if (currentEvent === 'token' && typeof payload.text === 'string') {
            params.onToken(payload.text);
          } else if (currentEvent === 'done') {
            params.onDone(payload as StreamDonePayload);
          } else if (currentEvent === 'error') {
            params.onError(payload.message || 'Đã xảy ra lỗi khi xử lý câu hỏi');
          }
        } catch {
          // Bỏ qua chunk chưa đầy đủ
        }
      }
    }
  }
}