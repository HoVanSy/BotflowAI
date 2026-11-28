export function createWidgetStyles(themeColor: string, position: 'bottom-right' | 'bottom-left'): string {
  const sideRule = position === 'bottom-left' ? 'left: 20px;' : 'right: 20px;';

  return `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      --bf-primary: ${themeColor};
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .bf-container {
      position: fixed;
      bottom: max(20px, env(safe-area-inset-bottom, 20px));
      ${sideRule}
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      align-items: ${position === 'bottom-left' ? 'flex-start' : 'flex-end'};
      gap: 12px;
    }

    .bf-launcher {
      width: 56px;
      height: 56px;
      border-radius: 9999px;
      border: none;
      background: var(--bf-primary);
      color: #ffffff;
      cursor: pointer;
      touch-action: manipulation;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.18);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.18s ease, box-shadow 0.18s ease;
    }

    .bf-launcher:hover {
      transform: scale(1.06);
      box-shadow: 0 14px 30px rgba(0, 0, 0, 0.24);
    }

    .bf-launcher:focus-visible {
      outline: 3px solid var(--bf-primary);
      outline-offset: 3px;
    }

    .bf-window {
      width: 380px;
      max-width: calc(100vw - 32px);
      height: 540px;
      max-height: calc(100dvh - 104px);
      background: #ffffff;
      border-radius: 16px;
      box-shadow: 0 20px 45px rgba(15, 23, 42, 0.18);
      border: 1px solid #e2e8f0;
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
      padding: 12px 14px;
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
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bf-close {
      background: rgba(255, 255, 255, 0.18);
      border: none;
      color: #ffffff;
      width: 36px;
      height: 36px;
      border-radius: 8px;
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
      background: #f8fafc;
    }

    .bf-msg {
      max-width: 84%;
      padding: 10px 14px;
      border-radius: 14px;
      font-size: 14px;
      line-height: 1.5;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }

    .bf-msg-assistant {
      align-self: flex-start;
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #e2e8f0;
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
      color: #475569;
    }

    .bf-form {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px;
      background: #ffffff;
      border-top: 1px solid #e2e8f0;
    }

    .bf-input {
      flex: 1;
      min-width: 0;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 16px;
      outline: none;
      color: #0f172a;
      background: #ffffff;
    }

    @media (min-width: 640px) {
      .bf-input {
        font-size: 14px;
      }
    }

    .bf-input:focus {
      border-color: var(--bf-primary);
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.18);
    }

    .bf-send {
      border: none;
      background: var(--bf-primary);
      color: #ffffff;
      border-radius: 10px;
      min-height: 40px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      touch-action: manipulation;
      flex-shrink: 0;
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
      color: #64748b;
      padding: 5px 8px 8px;
      background: #ffffff;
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
