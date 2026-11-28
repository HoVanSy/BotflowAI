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
      background: var(--bf-primary);
      color: #ffffff;
      padding: 14px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .bf-header-info {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .bf-dot {
      width: 9px;
      height: 9px;
      border-radius: 9999px;
      background: #4ade80;
      flex-shrink: 0;
    }

    .bf-title {
      font-size: 15px;
      font-weight: 650;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bf-close {
      background: rgba(255, 255, 255, 0.18);
      border: none;
      color: #ffffff;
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
      background: rgba(255, 255, 255, 0.3);
    }

    .bf-close:focus-visible {
      outline: 2px solid #ffffff;
      outline-offset: 2px;
    }

    .bf-messages {
      flex: 1;
      padding: 16px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: var(--bf-canvas);
    }

    .bf-msg {
      max-width: 84%;
      padding: 10px 14px;
      border-radius: 16px;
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
      border-bottom-left-radius: 4px;
    }

    .bf-msg-user {
      align-self: flex-end;
      background: var(--bf-primary);
      color: #ffffff;
      border-bottom-right-radius: 4px;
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
      gap: 8px;
      padding: 14px;
      background: var(--bf-surface);
      border-top: 1px solid var(--bf-border);
    }

    .bf-input {
      flex: 1;
      min-width: 0;
      min-height: 44px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 16px;
      outline: none;
      color: #0f172a;
      background: var(--bf-surface);
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .bf-input:focus {
      border-color: var(--bf-primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--bf-primary) 20%, transparent);
    }

    .bf-send {
      border: none;
      background: var(--bf-primary);
      color: #ffffff;
      border-radius: 10px;
      min-height: 44px;
      padding: 10px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      touch-action: manipulation;
      flex-shrink: 0;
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
