(function(){"use strict";async function z(e){const t=`${e.apiUrl.replace(/\/+$/,"")}/api/v1/chat/stream`,o=await fetch(t,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chatbotId:e.chatbotId,sessionId:e.sessionId,message:e.message})});if(!o.ok||!o.body){e.onError(`Không thể kết nối máy chủ (${o.status})`);return}const c=o.body.getReader(),r=new TextDecoder;let g="",p="message";for(;;){const{done:k,value:y}=await c.read();if(k)break;g+=r.decode(y,{stream:!0});const b=g.split(`
`);g=b.pop()??"";for(const v of b){const d=v.trim();if(!d){p="message";continue}if(d.startsWith("event:")){p=d.slice(6).trim();continue}if(d.startsWith("data:")){const E=d.slice(5).trim();try{const u=JSON.parse(E);p==="token"&&typeof u.text=="string"?e.onToken(u.text):p==="done"?e.onDone(u):p==="error"&&e.onError(u.message||"Đã xảy ra lỗi khi xử lý câu hỏi")}catch{}}}}}function M(e,t){return`
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      --bf-primary: ${e};
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .bf-container {
      position: fixed;
      bottom: 20px;
      ${t==="bottom-left"?"left: 20px;":"right: 20px;"}
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      align-items: ${t==="bottom-left"?"flex-start":"flex-end"};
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

    .bf-window {
      width: 380px;
      max-width: calc(100vw - 32px);
      height: 540px;
      max-height: calc(100vh - 100px);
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
      transition: opacity 0.2s ease, transform 0.2s ease;
    }

    .bf-window.bf-open {
      opacity: 1;
      transform: translateY(0) scale(1);
      pointer-events: auto;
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
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bf-close {
      background: rgba(255, 255, 255, 0.16);
      border: none;
      color: #ffffff;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .bf-close:hover {
      background: rgba(255, 255, 255, 0.28);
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
      word-wrap: break-word;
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
      color: #64748b;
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
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 14px;
      outline: none;
      color: #0f172a;
      background: #ffffff;
    }

    .bf-input:focus {
      border-color: var(--bf-primary);
    }

    .bf-send {
      border: none;
      background: var(--bf-primary);
      color: #ffffff;
      border-radius: 10px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }

    .bf-send:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .bf-footer {
      text-align: center;
      font-size: 11px;
      color: #94a3b8;
      padding: 5px 8px 8px;
      background: #ffffff;
    }
  `}function U(e){const t=`botflow_visitor_${e}`;try{const o=localStorage.getItem(t);if(o)return o;const c=typeof crypto<"u"&&crypto.randomUUID?crypto.randomUUID():`visitor_${Date.now()}_${Math.random().toString(36).slice(2,10)}`;return localStorage.setItem(t,c),c}catch{return`visitor_${Date.now()}`}}async function S(e){const t=document.getElementById("botflow-widget-host");t&&t.remove();const o=e.apiUrl.replace(/\/+$/,""),c=U(e.chatbotId);let r={themeColor:"#2563eb",position:"bottom-right",welcomeMessage:"Xin chào! Tôi có thể giúp gì cho bạn?",placeholder:"Nhập câu hỏi của bạn...",botTitle:"BotFlow AI",showBranding:!0};try{const n=await fetch(`${o}/api/v1/chat/widget-config/${e.chatbotId}`);if(n.ok){const s=await n.json();s!=null&&s.widgetConfig&&(r={...r,...s.widgetConfig})}}catch{}const g=document.createElement("div");g.id="botflow-widget-host",document.body.appendChild(g);const p=g.attachShadow({mode:"open"}),k=document.createElement("style");k.textContent=M(r.themeColor,r.position),p.appendChild(k);const y=document.createElement("div");y.className="bf-container";const b=document.createElement("div");b.className="bf-window";const v=document.createElement("div");v.className="bf-header";const d=document.createElement("div");d.className="bf-header-info";const E=document.createElement("span");E.className="bf-dot";const u=document.createElement("span");u.className="bf-title",u.textContent=r.botTitle,d.append(E,u);const h=document.createElement("button");h.className="bf-close",h.type="button",h.setAttribute("aria-label","Đóng khung chat"),h.textContent="✕",v.append(d,h);const i=document.createElement("div");i.className="bf-messages";function T(n,s){const f=document.createElement("div");f.className=`bf-msg ${n==="user"?"bf-msg-user":"bf-msg-assistant"}`;const m=document.createElement("div");return m.textContent=s,f.appendChild(m),i.appendChild(f),i.scrollTop=i.scrollHeight,{appendText(a){m.textContent=(m.textContent||"")+a,i.scrollTop=i.scrollHeight},setText(a){m.textContent=a,i.scrollTop=i.scrollHeight},attachCitations(a){if(!a||a.length===0)return;const L=Array.from(new Set(a.map(j=>j.filename))),$=document.createElement("div");$.className="bf-citations",$.textContent=`Nguồn: ${L.join(", ")}`,f.appendChild($),i.scrollTop=i.scrollHeight}}}T("assistant",r.welcomeMessage);const C=document.createElement("form");C.className="bf-form";const l=document.createElement("input");l.className="bf-input",l.type="text",l.placeholder=r.placeholder,l.autocomplete="off";const x=document.createElement("button");if(x.className="bf-send",x.type="submit",x.textContent="Gửi",C.append(l,x),b.append(v,i,C),r.showBranding){const n=document.createElement("div");n.className="bf-footer",n.textContent="Powered by BotFlow AI",b.appendChild(n)}const w=document.createElement("button");w.className="bf-launcher",w.type="button",w.setAttribute("aria-label","Mở trợ lý AI"),w.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>',y.append(b,w),p.appendChild(y);let I=!1,N=!1;function B(n){I=n!==void 0?n:!I,b.classList.toggle("bf-open",I),I&&setTimeout(()=>l.focus(),50)}w.addEventListener("click",()=>B()),h.addEventListener("click",()=>B(!1)),C.addEventListener("submit",async n=>{n.preventDefault();const s=l.value.trim();if(!s||N)return;l.value="",N=!0,x.disabled=!0,T("user",s);const f=T("assistant","");let m=!1;await z({apiUrl:o,chatbotId:e.chatbotId,sessionId:c,message:s,onToken:a=>{m=!0,f.appendText(a)},onDone:a=>{m||f.setText("Xin lỗi, tôi chưa tạo được câu trả lời."),f.attachCitations(a.citations)},onError:a=>{f.setText(`Lỗi: ${a}`)}}),N=!1,x.disabled=!1,l.focus()})}function D(){const e=document.currentScript||document.querySelector("script[data-chatbot-id]");if(!e)return;const t=e.getAttribute("data-chatbot-id");if(!t)return;const o=e.getAttribute("data-api-url")||"http://localhost:3001",c=()=>{S({chatbotId:t,apiUrl:o})};document.readyState==="loading"?document.addEventListener("DOMContentLoaded",c):c()}window.BotFlowWidget={init:S},D()})();
