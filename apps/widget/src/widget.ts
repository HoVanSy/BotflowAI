import { streamChatMessage, type CitationItem } from './sse-client.js';
import { createWidgetStyles } from './styles.js';

export interface WidgetMountOptions {
  chatbotId: string;
  apiUrl: string;
}

interface RemoteWidgetConfig {
  themeColor: string;
  position: 'bottom-right' | 'bottom-left';
  launcherIcon: 'chat' | 'bot' | 'headphones' | 'sparkles';
  welcomeMessage: string;
  placeholder: string;
  botTitle: string;
  showBranding: boolean;
}

const launcherIconSvg: Record<RemoteWidgetConfig['launcherIcon'], string> = {
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>',
  bot: '<path d="M12 8V4H8"></path><rect x="3" y="8" width="18" height="12" rx="2"></rect><path d="M10 12h.01"></path><path d="M16 12h.01"></path><path d="M7 16h10"></path>',
  headphones:
    '<path d="M3 14v-3a9 9 0 0 1 18 0v3"></path><path d="M5 14h2v6H5a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Z"></path><path d="M17 14h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2Z"></path>',
  sparkles:
    '<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"></path><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1L19 14Z"></path>',
};

function createIconMarkup(icon: RemoteWidgetConfig['launcherIcon'], size: number): string {
  const paths = launcherIconSvg[icon] ?? launcherIconSvg.chat;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function getOrCreateVisitorId(chatbotId: string): string {
  const key = `botflow_visitor_${chatbotId}`;
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `visitor_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(key, generated);
    return generated;
  } catch {
    return `visitor_${Date.now()}`;
  }
}

export async function mountBotFlowWidget(options: WidgetMountOptions) {
  const existingHost = document.getElementById('botflow-widget-host');
  if (existingHost) existingHost.remove();

  const baseUrl = options.apiUrl.replace(/\/+$/, '');
  const visitorId = getOrCreateVisitorId(options.chatbotId);

  let config: RemoteWidgetConfig = {
    themeColor: '#2563eb',
    position: 'bottom-right',
    launcherIcon: 'chat',
    welcomeMessage: 'Xin chào! Tôi có thể giúp gì cho bạn?',
    placeholder: 'Nhập câu hỏi của bạn...',
    botTitle: 'BotFlow AI',
    showBranding: true,
  };

  try {
    const res = await fetch(`${baseUrl}/api/v1/chat/widget-config/${options.chatbotId}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.widgetConfig) {
        config = { ...config, ...data.widgetConfig };
      }
    } else {
      console.warn('[BotFlow Widget] Không tải được widget-config:', res.status);
    }
  } catch (err) {
    console.warn('[BotFlow Widget] Lỗi kết nối tới API:', baseUrl, err);
  }

  const host = document.createElement('div');
  host.id = 'botflow-widget-host';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = createWidgetStyles(config.themeColor, config.position);
  shadow.appendChild(styleEl);

  const container = document.createElement('div');
  container.className = 'bf-container';

  const chatWindow = document.createElement('div');
  chatWindow.className = 'bf-window';
  chatWindow.setAttribute('role', 'dialog');
  chatWindow.setAttribute('aria-label', config.botTitle);

  // Header
  const header = document.createElement('div');
  header.className = 'bf-header';

  const headerInfo = document.createElement('div');
  headerInfo.className = 'bf-header-info';

  const headerAvatar = document.createElement('span');
  headerAvatar.className = 'bf-header-avatar';
  headerAvatar.innerHTML = createIconMarkup(config.launcherIcon, 20);

  const dot = document.createElement('span');
  dot.className = 'bf-dot';
  headerAvatar.appendChild(dot);

  const title = document.createElement('span');
  title.className = 'bf-title';
  title.textContent = config.botTitle;

  const liveBadge = document.createElement('span');
  liveBadge.className = 'bf-live';
  liveBadge.textContent = 'Live';

  const titleRow = document.createElement('div');
  titleRow.className = 'bf-title-row';
  titleRow.append(title, liveBadge);

  const subtitle = document.createElement('span');
  subtitle.className = 'bf-subtitle';
  subtitle.textContent = 'Trợ lý AI';

  const headerText = document.createElement('div');
  headerText.className = 'bf-header-text';
  headerText.append(titleRow, subtitle);

  headerInfo.append(headerAvatar, headerText);

  const closeBtn = document.createElement('button');
  closeBtn.className = 'bf-close';
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Đóng khung chat');
  closeBtn.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m18 6-12 12M6 6l12 12"></path></svg>';

  header.append(headerInfo, closeBtn);

  // Messages list
  const messagesBox = document.createElement('div');
  messagesBox.className = 'bf-messages';
  messagesBox.setAttribute('role', 'log');
  messagesBox.setAttribute('aria-live', 'polite');
  messagesBox.setAttribute('aria-label', 'Nội dung hội thoại');

  function appendMessage(role: 'user' | 'assistant' | 'human', initialText: string) {
    const keepAtBottom =
      messagesBox.scrollHeight - messagesBox.scrollTop - messagesBox.clientHeight < 80;
    const row = document.createElement('div');
    row.className = `bf-message-row bf-message-row-${role}`;

    if (role === 'assistant' || role === 'human') {
      const avatar = document.createElement('span');
      avatar.className = 'bf-message-avatar';
      avatar.innerHTML = createIconMarkup(config.launcherIcon, 14);
      row.appendChild(avatar);
    }

    const content = document.createElement('div');
    content.className = 'bf-message-content';

    const bubble = document.createElement('div');
    bubble.className = `bf-msg ${role === 'user' ? 'bf-msg-user' : 'bf-msg-assistant'}`;

    const textNode = document.createElement('div');
    textNode.textContent = initialText;
    bubble.appendChild(textNode);

    content.appendChild(bubble);
    row.appendChild(content);
    messagesBox.appendChild(row);
    if (keepAtBottom) {
      messagesBox.scrollTop = messagesBox.scrollHeight;
    }

    return {
      content,
      appendText(chunk: string) {
        textNode.textContent = (textNode.textContent || '') + chunk;
        if (
          messagesBox.scrollHeight - messagesBox.scrollTop - messagesBox.clientHeight < 80
        ) {
          messagesBox.scrollTop = messagesBox.scrollHeight;
        }
      },
      setText(full: string) {
        textNode.textContent = full;
        if (
          messagesBox.scrollHeight - messagesBox.scrollTop - messagesBox.clientHeight < 80
        ) {
          messagesBox.scrollTop = messagesBox.scrollHeight;
        }
      },
      attachCitations(citations?: CitationItem[]) {
        if (!citations || citations.length === 0) return;
        const uniqueNames = Array.from(new Set(citations.map((c) => c.filename)));
        const citeEl = document.createElement('div');
        citeEl.className = 'bf-citations';
        citeEl.textContent = `Nguồn: ${uniqueNames.join(', ')}`;
        bubble.appendChild(citeEl);
        messagesBox.scrollTop = messagesBox.scrollHeight;
      },
    };
  }

  const welcome = appendMessage('assistant', config.welcomeMessage);
  const suggestions = document.createElement('div');
  suggestions.className = 'bf-suggestions';
  for (const text of [
    'Tóm tắt nội dung tài liệu?',
    'Chính sách hỗ trợ?',
    'Tính năng nổi bật?',
  ]) {
    const suggestion = document.createElement('button');
    suggestion.type = 'button';
    suggestion.className = 'bf-suggestion';
    suggestion.textContent = text;
    suggestion.addEventListener('click', () => void sendQuestion(text));
    suggestions.appendChild(suggestion);
  }
  welcome.content.appendChild(suggestions);

  // Input form
  const form = document.createElement('form');
  form.className = 'bf-form';

  const input = document.createElement('input');
  input.className = 'bf-input';
  input.type = 'text';
  input.placeholder = config.placeholder;
  input.setAttribute('aria-label', config.placeholder);
  input.autocomplete = 'off';

  const sendBtn = document.createElement('button');
  sendBtn.className = 'bf-send';
  sendBtn.type = 'submit';
  sendBtn.disabled = true;
  sendBtn.setAttribute('aria-label', 'Gửi tin nhắn');
  sendBtn.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"></path><path d="M22 2 11 13"></path></svg>';

  form.append(input, sendBtn);
  chatWindow.append(header, messagesBox, form);

  if (config.showBranding) {
    const footer = document.createElement('div');
    footer.className = 'bf-footer';
    footer.textContent = 'Powered by BotFlow AI';
    chatWindow.appendChild(footer);
  }

  // Launcher button
  const launcher = document.createElement('button');
  launcher.className = 'bf-launcher';
  launcher.type = 'button';
  launcher.setAttribute('aria-label', `Mở chat với ${config.botTitle}`);
  launcher.innerHTML = createIconMarkup(config.launcherIcon, 26);

  container.append(chatWindow, launcher);
  shadow.appendChild(container);

  let isOpen = false;
  let isStreaming = false;
  let humanHandoffActive = false;
  const receivedPublicMessageIds = new Set<string>();

  const backToAiBtn = document.createElement('button');
  backToAiBtn.type = 'button';
  backToAiBtn.className = 'bf-back-to-ai';
  backToAiBtn.textContent = 'Nói chuyện với nhân viên';
  backToAiBtn.style.display = 'inline-flex';
  header.appendChild(backToAiBtn);

  void fetch(`${baseUrl}/api/v1/chat/back-to-ai`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chatbotId: options.chatbotId,
      sessionId: visitorId,
    }),
  }).catch(() => undefined);

  async function requestHumanHandoff() {
    if (humanHandoffActive) return;
    suggestions.remove();
    appendMessage('user', 'Nói chuyện với nhân viên');
    appendMessage(
      'assistant',
      'Đang kết nối bạn với nhân viên hỗ trợ...'
    );

    try {
      const res = await fetch(`${baseUrl}/api/v1/chat/handoff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatbotId: options.chatbotId,
          sessionId: visitorId,
        }),
      });
      if (!res.ok) throw new Error(`Máy chủ trả về ${res.status}`);
      humanHandoffActive = true;
      backToAiBtn.textContent = 'Quay lại AI';
      subtitle.textContent = 'Đang chờ nhân viên hỗ trợ';
    } catch (err) {
      appendMessage(
        'assistant',
        err instanceof Error
          ? `Không thể yêu cầu nhân viên: ${err.message}`
          : 'Không thể yêu cầu nhân viên hỗ trợ.'
      );
    }
  }

  backToAiBtn.addEventListener('click', async () => {
    if (!humanHandoffActive) {
      await requestHumanHandoff();
      return;
    }
    try {
      const res = await fetch(`${baseUrl}/api/v1/chat/back-to-ai`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatbotId: options.chatbotId,
          sessionId: visitorId,
        }),
      });
      if (!res.ok) throw new Error(`Máy chủ trả về ${res.status}`);
      humanHandoffActive = false;
      backToAiBtn.textContent = 'Nói chuyện với nhân viên';
      subtitle.textContent = 'Trợ lý AI';
      appendMessage(
        'assistant',
        'Cuộc trò chuyện đã quay lại BotFlow AI. Tôi có thể tiếp tục hỗ trợ bạn.'
      );
    } catch (err) {
      appendMessage(
        'assistant',
        err instanceof Error
          ? `Không thể quay lại AI: ${err.message}`
          : 'Không thể quay lại trò chuyện với AI.'
      );
    }
  });

  async function pollHumanMessages(hydrate = false) {
    try {
      const res = await fetch(
        `${baseUrl}/api/v1/chat/public-messages/${options.chatbotId}?sessionId=${encodeURIComponent(visitorId)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      const rows = Array.isArray(data.messages) ? data.messages : [];
      for (const row of rows) {
        if (!row.id || receivedPublicMessageIds.has(row.id)) continue;
        receivedPublicMessageIds.add(row.id);
        if (hydrate) {
          if (row.role === 'assistant') {
            if (row.content === config.welcomeMessage) continue;
            appendMessage('assistant', row.content);
          } else if (row.role === 'user') {
            appendMessage('user', row.content);
          } else if (row.role === 'human') {
            appendMessage('human', row.content);
          }
        } else if (row.role === 'human') {
          appendMessage('human', row.content);
          subtitle.textContent = 'Nhân viên hỗ trợ đang trực tuyến';
        }
      }
    } catch {
      // Tiếp tục thử lại ở chu kỳ tiếp theo.
    }
  }

  void pollHumanMessages(true);
  window.setInterval(() => void pollHumanMessages(false), 3000);

  function toggleWindow(forceState?: boolean) {
    isOpen = forceState !== undefined ? forceState : !isOpen;
    chatWindow.classList.toggle('bf-open', isOpen);
    if (isOpen) {
      setTimeout(() => input.focus(), 50);
    }
  }

  async function sendQuestion(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (!question || isStreaming) return;

    suggestions.remove();
    input.value = '';
    isStreaming = true;
    sendBtn.disabled = true;

    appendMessage('user', question);

    if (humanHandoffActive) {
      try {
        const res = await fetch(`${baseUrl}/api/v1/chat/visitor-message`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chatbotId: options.chatbotId,
            sessionId: visitorId,
            content: question,
          }),
        });
        if (!res.ok) throw new Error(`Máy chủ trả về ${res.status}`);
      } catch (err) {
        appendMessage(
          'assistant',
          err instanceof Error
            ? `Không thể gửi cho nhân viên: ${err.message}`
            : 'Không thể gửi tin nhắn cho nhân viên.'
        );
      } finally {
        isStreaming = false;
        sendBtn.disabled = !input.value.trim();
        input.focus();
      }
      return;
    }

    const botBubble = appendMessage('assistant', 'Đang suy nghĩ...');
    let hasReceivedToken = false;

    try {
      await streamChatMessage({
        apiUrl: baseUrl,
        chatbotId: options.chatbotId,
        sessionId: visitorId,
        message: question,
        onToken: (token) => {
          if (!hasReceivedToken) {
            botBubble.setText('');
            hasReceivedToken = true;
          }
          botBubble.appendText(token);
        },
        onDone: (meta) => {
          if (!hasReceivedToken) {
            if (meta.handoff) {
              humanHandoffActive = true;
              backToAiBtn.textContent = 'Quay lại AI';
              subtitle.textContent = 'Đang chờ nhân viên hỗ trợ';
              botBubble.setText(
                'Đã chuyển yêu cầu của bạn đến nhân viên hỗ trợ.'
              );
            } else {
              botBubble.setText('Xin lỗi, tôi chưa tạo được câu trả lời.');
            }
          }
          botBubble.attachCitations(meta.citations);
        },
        onError: (errMsg) => {
          botBubble.setText(`Lỗi: ${errMsg}`);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể kết nối tới máy chủ API';
      botBubble.setText(`Lỗi kết nối (${baseUrl}): ${msg}`);
    } finally {
      isStreaming = false;
      sendBtn.disabled = !input.value.trim();
      input.focus();
    }
  }

  input.addEventListener('input', () => {
    sendBtn.disabled = isStreaming || !input.value.trim();
  });

  launcher.addEventListener('click', () => toggleWindow());
  closeBtn.addEventListener('click', () => toggleWindow(false));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void sendQuestion(input.value);
  });
}