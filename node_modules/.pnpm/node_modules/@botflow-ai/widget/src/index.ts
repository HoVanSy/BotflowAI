import { mountBotFlowWidget, type WidgetMountOptions } from './widget.js';

declare global {
  interface Window {
    BotFlowWidget?: {
      init: (options: WidgetMountOptions) => Promise<void>;
    };
  }
}

function autoInitFromScriptTag() {
  const scriptEl =
    (document.currentScript as HTMLScriptElement | null) ||
    (document.querySelector('script[data-chatbot-id]') as HTMLScriptElement | null);

  if (!scriptEl) return;

  const chatbotId = scriptEl.getAttribute('data-chatbot-id');
  if (!chatbotId) return;

  const apiUrl = scriptEl.getAttribute('data-api-url') || 'http://localhost:3001';

  const boot = () => {
    void mountBotFlowWidget({ chatbotId, apiUrl });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}

window.BotFlowWidget = {
  init: mountBotFlowWidget,
};

autoInitFromScriptTag();