import { streamChatMessage, type CitationItem } from './sse-client.js';
import { createWidgetStyles } from './styles.js';

export interface WidgetMountOptions {
  chatbotId: string;
  apiUrl: string;
}

interface RemoteWidgetConfig {
  themeColor: string;
  position: 'bottom-right' | 'bottom-left';
  welcomeMessage: string;
  placeholder: string;
  botTitle: string;
  showBranding: boolean;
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

  const dot = document.createElement('span');
  dot.className = 'bf-dot';

  const title = document.createElement('span');
  title.className = 'bf-title';
  title.textContent = config.botTitle;

  headerInfo.append(dot, title);

  const closeBtn = document.createElement('button');
  closeBtn.className = 'bf-close';
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Đóng khung chat');
  closeBtn.textContent = '✕';

  header.append(headerInfo, closeBtn);

  // Messages list
  const messagesBox = document.createElement('div');
  messagesBox.className = 'bf-messages';
  messagesBox.setAttribute('role', 'log');
  messagesBox.setAttribute('aria-live', 'polite');
  messagesBox.setAttribute('aria-label', 'Nội dung hội thoại');

  function appendMessage(role: 'user' | 'assistant', initialText: string) {
    const bubble = document.createElement('div');
    bubble.className = `bf-msg ${role === 'user' ? 'bf-msg-user' : 'bf-msg-assistant'}`;

    const textNode = document.createElement('div');
    textNode.textContent = initialText;
    bubble.appendChild(textNode);

    messagesBox.appendChild(bubble);
    messagesBox.scrollTop = messagesBox.scrollHeight;

    return {
      appendText(chunk: string) {
        textNode.textContent = (textNode.textContent || '') + chunk;
        messagesBox.scrollTop = messagesBox.scrollHeight;
      },
      setText(full: string) {
        textNode.textContent = full;
        messagesBox.scrollTop = messagesBox.scrollHeight;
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

  appendMessage('assistant', config.welcomeMessage);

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
  sendBtn.textContent = 'Gửi';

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
  launcher.setAttribute('aria-label', 'Mở trợ lý AI');
  launcher.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>`;

  container.append(chatWindow, launcher);
  shadow.appendChild(container);

  let isOpen = false;
  let isStreaming = false;

  function toggleWindow(forceState?: boolean) {
    isOpen = forceState !== undefined ? forceState : !isOpen;
    chatWindow.classList.toggle('bf-open', isOpen);
    if (isOpen) {
      setTimeout(() => input.focus(), 50);
    }
  }

  launcher.addEventListener('click', () => toggleWindow());
  closeBtn.addEventListener('click', () => toggleWindow(false));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const question = input.value.trim();
    if (!question || isStreaming) return;

    input.value = '';
    isStreaming = true;
    sendBtn.disabled = true;

    appendMessage('user', question);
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
            botBubble.setText('Xin lỗi, tôi chưa tạo được câu trả lời.');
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
      sendBtn.disabled = false;
      input.focus();
    }
  });
}