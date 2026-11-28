(function(){"use strict";async function L(e){const i=`${e.apiUrl.replace(/\/+$/,"")}/api/v1/chat/stream`,n=await fetch(i,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chatbotId:e.chatbotId,sessionId:e.sessionId,message:e.message})});if(!n.ok||!n.body){e.onError(`Không thể kết nối máy chủ (${n.status})`);return}const f=n.body.getReader(),r=new TextDecoder;let h="",u="message";for(;;){const{done:k,value:v}=await f.read();if(k)break;h+=r.decode(v,{stream:!0});const c=h.split(`
`);h=c.pop()??"";for(const y of c){const p=y.trim();if(!p){u="message";continue}if(p.startsWith("event:")){u=p.slice(6).trim();continue}if(p.startsWith("data:")){const E=p.slice(5).trim();try{const m=JSON.parse(E);u==="token"&&typeof m.text=="string"?e.onToken(m.text):u==="done"?e.onDone(m):u==="error"&&e.onError(m.message||"Đã xảy ra lỗi khi xử lý câu hỏi")}catch{}}}}}function z(e,i){return`
    :host {
      all: initial;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #0f172a;
      --bf-primary: ${e};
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
      ${i==="bottom-left"?"left: 20px;":"right: 20px;"}
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      align-items: ${i==="bottom-left"?"flex-start":"flex-end"};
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
        ${i==="bottom-left"?"left: 12px;":"right: 12px;"}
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
  `}function M(e){const i=`botflow_visitor_${e}`;try{const n=localStorage.getItem(i);if(n)return n;const f=typeof crypto<"u"&&crypto.randomUUID?crypto.randomUUID():`visitor_${Date.now()}_${Math.random().toString(36).slice(2,10)}`;return localStorage.setItem(i,f),f}catch{return`visitor_${Date.now()}`}}async function B(e){const i=document.getElementById("botflow-widget-host");i&&i.remove();const n=e.apiUrl.replace(/\/+$/,""),f=M(e.chatbotId);let r={themeColor:"#2563eb",position:"bottom-right",welcomeMessage:"Xin chào! Tôi có thể giúp gì cho bạn?",placeholder:"Nhập câu hỏi của bạn...",botTitle:"BotFlow AI",showBranding:!0};try{const t=await fetch(`${n}/api/v1/chat/widget-config/${e.chatbotId}`);if(t.ok){const d=await t.json();d!=null&&d.widgetConfig&&(r={...r,...d.widgetConfig})}else console.warn("[BotFlow Widget] Không tải được widget-config:",t.status)}catch(t){console.warn("[BotFlow Widget] Lỗi kết nối tới API:",n,t)}const h=document.createElement("div");h.id="botflow-widget-host",document.body.appendChild(h);const u=h.attachShadow({mode:"open"}),k=document.createElement("style");k.textContent=z(r.themeColor,r.position),u.appendChild(k);const v=document.createElement("div");v.className="bf-container";const c=document.createElement("div");c.className="bf-window",c.setAttribute("role","dialog"),c.setAttribute("aria-label",r.botTitle);const y=document.createElement("div");y.className="bf-header";const p=document.createElement("div");p.className="bf-header-info";const E=document.createElement("span");E.className="bf-dot";const m=document.createElement("span");m.className="bf-title",m.textContent=r.botTitle,p.append(E,m);const x=document.createElement("button");x.className="bf-close",x.type="button",x.setAttribute("aria-label","Đóng khung chat"),x.textContent="✕",y.append(p,x);const a=document.createElement("div");a.className="bf-messages",a.setAttribute("role","log"),a.setAttribute("aria-live","polite"),a.setAttribute("aria-label","Nội dung hội thoại");function T(t,d){const s=document.createElement("div");s.className=`bf-msg ${t==="user"?"bf-msg-user":"bf-msg-assistant"}`;const b=document.createElement("div");return b.textContent=d,s.appendChild(b),a.appendChild(s),a.scrollTop=a.scrollHeight,{appendText(o){b.textContent=(b.textContent||"")+o,a.scrollTop=a.scrollHeight},setText(o){b.textContent=o,a.scrollTop=a.scrollHeight},attachCitations(o){if(!o||o.length===0)return;const $=Array.from(new Set(o.map(D=>D.filename))),A=document.createElement("div");A.className="bf-citations",A.textContent=`Nguồn: ${$.join(", ")}`,s.appendChild(A),a.scrollTop=a.scrollHeight}}}T("assistant",r.welcomeMessage);const C=document.createElement("form");C.className="bf-form";const l=document.createElement("input");l.className="bf-input",l.type="text",l.placeholder=r.placeholder,l.setAttribute("aria-label",r.placeholder),l.autocomplete="off";const g=document.createElement("button");if(g.className="bf-send",g.type="submit",g.textContent="Gửi",C.append(l,g),c.append(y,a,C),r.showBranding){const t=document.createElement("div");t.className="bf-footer",t.textContent="Powered by BotFlow AI",c.appendChild(t)}const w=document.createElement("button");w.className="bf-launcher",w.type="button",w.setAttribute("aria-label","Mở trợ lý AI"),w.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>',v.append(c,w),u.appendChild(v);let I=!1,N=!1;function S(t){I=t!==void 0?t:!I,c.classList.toggle("bf-open",I),I&&setTimeout(()=>l.focus(),50)}w.addEventListener("click",()=>S()),x.addEventListener("click",()=>S(!1)),C.addEventListener("submit",async t=>{t.preventDefault();const d=l.value.trim();if(!d||N)return;l.value="",N=!0,g.disabled=!0,T("user",d);const s=T("assistant","Đang suy nghĩ...");let b=!1;try{await L({apiUrl:n,chatbotId:e.chatbotId,sessionId:f,message:d,onToken:o=>{b||(s.setText(""),b=!0),s.appendText(o)},onDone:o=>{b||s.setText("Xin lỗi, tôi chưa tạo được câu trả lời."),s.attachCitations(o.citations)},onError:o=>{s.setText(`Lỗi: ${o}`)}})}catch(o){const $=o instanceof Error?o.message:"Không thể kết nối tới máy chủ API";s.setText(`Lỗi kết nối (${n}): ${$}`)}finally{N=!1,g.disabled=!1,l.focus()}})}function U(){const e=document.currentScript||document.querySelector("script[data-chatbot-id]");if(!e)return;const i=e.getAttribute("data-chatbot-id");if(!i)return;const n=e.getAttribute("data-api-url")||"http://localhost:3001",f=()=>{B({chatbotId:i,apiUrl:n})};document.readyState==="loading"?document.addEventListener("DOMContentLoaded",f):f()}window.BotFlowWidget={init:B},U()})();
