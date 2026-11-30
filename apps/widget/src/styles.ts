export function createWidgetStyles(themeColor: string, position: 'bottom-right' | 'bottom-left'): string {
  const sideRule = position === 'bottom-left' ? 'left: 20px;' : 'right: 20px;';

  return `
    :host {
      all: initial;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #0f172a;
      --bf-primary: ${themeColor};
      --bf-surface: #ffffff;
      --bf-canvas: #f8fafc;
      --bf-border: #e2e8f0;
      --bf-muted: #64748b;
      --bf-radius: 16px;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    button,
    input {
      font-family: inherit;
    }

    .bf-container {
      position: fixed;
      bottom: max(16px, env(safe-area-inset-bottom, 16px));
      ${sideRule}
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      align-items: ${position === 'bottom-left' ? 'flex-start' : 'flex-end'};
      gap: 12px;
      max-width: calc(100vw - 32px);
    }

    .bf-launcher {
      width: 60px;
      height: 60px;
      border-radius: 9999px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: var(--bf-primary);
      color: #ffffff;
      cursor: pointer;
      touch-action: manipulation;
      box-shadow: 0 12px 28px rgba(15, 23, 42, 0.2);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
    }

    .bf-launcher:hover {
      transform: translateY(-2px);
      box-shadow: 0 16px 34px rgba(15, 23, 42, 0.24);
    }

    .bf-launcher:focus-visible {
      outline: 3px solid color-mix(in srgb, var(--bf-primary) 42%, white);
      outline-offset: 3px;
    }

    .bf-window {
      width: 380px;
      max-width: calc(100vw - 32px);
      height: 560px;
      max-height: calc(100dvh - 112px);
      background: var(--bf-surface);
      border-radius: var(--bf-radius);
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.2), 0 2px 8px rgba(15, 23, 42, 0.08);
      border: 1px solid var(--bf-border);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      opacity: 0;
      transform: translateY(12px) scale(0.98);
      pointer-events: none;
      visibility: hidden;
      transition: opacity 0.2s ease, transform 0.2s ease, visibility 0.2s ease;
    }

    .bf-window.bf-open {
      opacity: 1;
      transform: translateY(0) scale(1);
      pointer-events: auto;
      visibility: visible;
    }

    .bf-header {
      background: var(--bf-surface);
      color: #0f172a;
      padding: 12px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      border-bottom: 1px solid var(--bf-border);
    }

    .bf-header-info {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .bf-header-avatar {
      position: relative;
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: var(--bf-primary);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .bf-dot {
      position: absolute;
      right: -2px;
      bottom: -2px;
      width: 9px;
      height: 9px;
      border-radius: 9999px;
      background: #4ade80;
      border: 2px solid #ffffff;
    }

    .bf-header-text {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .bf-title-row {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    .bf-title {
      min-width: 0;
      font-size: 14px;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bf-live {
      flex-shrink: 0;
      padding: 2px 6px;
      border: 1px solid #a7f3d0;
      border-radius: 5px;
      background: #ecfdf5;
      color: #047857;
      font-size: 10px;
      font-weight: 600;
    }

    .bf-subtitle {
      color: #94a3b8;
      font-size: 11px;
      line-height: 1.3;
    }

    .bf-back-to-ai {
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      color: #1d4ed8;
      height: 32px;
      border-radius: 8px;
      padding: 0 8px;
      font-size: 10px;
      font-weight: 700;
      align-items: center;
      white-space: nowrap;
      cursor: pointer;
    }

    .bf-back-to-ai:hover {
      background: #2563eb;
      color: #ffffff;
    }

    .bf-close {
      background: #f1f5f9;
      border: none;
      color: #475569;
      width: 40px;
      height: 40px;
      border-radius: 10px;
      cursor: pointer;
      touch-action: manipulation;
      font-size: 16px;
      line-height: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      transition: background-color 0.15s ease;
    }

    .bf-close:hover {
      background: #e2e8f0;
    }

    .bf-close:focus-visible {
      outline: 2px solid var(--bf-primary);
      outline-offset: 2px;
    }

    .bf-messages {
      flex: 1;
      padding: 14px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: #f8fafc;
    }

    .bf-message-row {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      min-width: 0;
    }

    .bf-message-row-user {
      justify-content: flex-end;
    }

    .bf-message-avatar {
      width: 28px;
      height: 28px;
      margin-top: 2px;
      border-radius: 8px;
      background: var(--bf-primary);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .bf-message-content {
      min-width: 0;
      max-width: 85%;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .bf-msg {
      max-width: 100%;
      padding: 10px 12px;
      border-radius: 14px;
      font-size: 14px;
      line-height: 1.5;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }

    .bf-msg-assistant {
      align-self: flex-start;
      background: var(--bf-surface);
      color: #0f172a;
      border: 1px solid var(--bf-border);
      border-top-left-radius: 4px;
    }

    .bf-msg-user {
      align-self: flex-end;
      background: var(--bf-primary);
      color: #ffffff;
      border-top-right-radius: 4px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
    }

    .bf-suggestions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .bf-suggestion {
      min-height: 40px;
      padding: 6px 10px;
      border: 1px solid var(--bf-border);
      border-radius: 9999px;
      background: var(--bf-surface);
      color: #475569;
      font-size: 11px;
      line-height: 1.3;
      text-align: left;
      cursor: pointer;
      touch-action: manipulation;
      transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
    }

    .bf-suggestion:hover {
      border-color: var(--bf-primary);
      color: var(--bf-primary);
    }

    .bf-suggestion:focus-visible {
      outline: 2px solid var(--bf-primary);
      outline-offset: 2px;
    }

    .bf-citations {
      margin-top: 8px;
      padding-top: 6px;
      border-top: 1px dashed #cbd5e1;
      font-size: 11px;
      color: var(--bf-muted);
    }

    .bf-form {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 10px;
      background: var(--bf-surface);
      border-top: 1px solid var(--bf-border);
    }

    .bf-input {
      flex: 1;
      min-width: 0;
      min-height: 44px;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 10px 12px;
      font-size: 16px;
      outline: none;
      color: #0f172a;
      background: #f8fafc;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .bf-input:focus {
      background: var(--bf-surface);
      border-color: var(--bf-primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--bf-primary) 20%, transparent);
    }

    .bf-send {
      border: none;
      background: var(--bf-primary);
      color: #ffffff;
      border-radius: 12px;
      width: 44px;
      height: 44px;
      font-weight: 600;
      cursor: pointer;
      touch-action: manipulation;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: filter 0.15s ease, box-shadow 0.15s ease;
    }

    .bf-send:hover:not(:disabled) {
      filter: brightness(0.94);
    }

    .bf-send:focus-visible {
      outline: 2px solid var(--bf-primary);
      outline-offset: 2px;
    }

    .bf-send:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .bf-footer {
      text-align: center;
      font-size: 11px;
      color: var(--bf-muted);
      padding: 5px 8px 8px;
      background: var(--bf-surface);
    }

    @media (max-width: 480px) {
      .bf-container {
        bottom: max(12px, env(safe-area-inset-bottom, 12px));
        ${position === 'bottom-left' ? 'left: 12px;' : 'right: 12px;'}
      }

      .bf-window {
        width: min(380px, calc(100vw - 24px));
        height: min(560px, calc(100dvh - 96px));
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bf-launcher,
      .bf-window,
      .bf-close {
        transition: none;
      }
      .bf-launcher:hover {
        transform: none;
      }
    }
  `;
}
