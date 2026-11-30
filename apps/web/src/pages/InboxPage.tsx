import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Send } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface Conversation {
  id: string;
  chatbotId: string;
  chatbotName: string;
  visitorId: string;
  status: 'bot' | 'waiting_human' | 'human' | 'closed';
  assignedTo: string | null;
  assignedName: string | null;
  handoffRequestedAt: string | null;
  startedAt: string;
  unreadCount?: number;
}

interface InboxMessage {
  id: string;
  role: 'user' | 'assistant' | 'human' | 'system';
  senderId: string | null;
  senderName: string | null;
  content: string;
  createdAt: string;
}

export function InboxPage() {
  const { currentWorkspace } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [inboxView, setInboxView] = useState<'active' | 'history'>('active');
  const messageScrollRef = useRef<HTMLDivElement>(null);
  const keepAtBottomRef = useRef(true);

  const loadConversations = async () => {
    if (!currentWorkspace) return;
    try {
      const data = await apiFetch<{ conversations: Conversation[] }>(
        `/api/v1/chat/inbox?workspaceId=${currentWorkspace.id}`
      );
      const allHandoffs = (data.conversations || []).filter(
        (item) =>
          item.status === 'waiting_human' ||
          item.status === 'human' ||
          item.status === 'closed'
      );
      const active = allHandoffs.filter(
        (item) => item.status === 'waiting_human' || item.status === 'human'
      );
      const visible = inboxView === 'active' ? active : allHandoffs;
      setConversations(visible);
      setSelectedId((current) =>
        current && visible.some((item) => item.id === current)
          ? current
          : visible[0]?.id || ''
      );
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async (conversationId: string) => {
    if (!conversationId || !currentWorkspace) return;
    try {
      const data = await apiFetch<{ messages: InboxMessage[] }>(
        `/api/v1/chat/conversations/${conversationId}/messages?workspaceId=${currentWorkspace.id}`
      );
      setMessages(data.messages || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    void loadConversations();
    const interval = window.setInterval(() => void loadConversations(), 5000);
    return () => window.clearInterval(interval);
  }, [currentWorkspace?.id, inboxView]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    void loadMessages(selectedId);
    const interval = window.setInterval(() => void loadMessages(selectedId), 3000);
    return () => window.clearInterval(interval);
  }, [selectedId, currentWorkspace?.id]);

  useEffect(() => {
    if (messageScrollRef.current && keepAtBottomRef.current) {
      messageScrollRef.current.scrollTop = messageScrollRef.current.scrollHeight;
    }
  }, [messages]);

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !currentWorkspace || !reply.trim()) return;
    setSending(true);
    try {
      await apiFetch(`/api/v1/chat/conversations/${selectedId}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: currentWorkspace.id,
          content: reply.trim(),
        }),
      });
      setReply('');
      await loadMessages(selectedId);
    } catch (err: any) {
      alert(err.message || 'Không thể gửi tin nhắn');
    } finally {
      setSending(false);
    }
  };

  const selected = conversations.find((item) => item.id === selectedId);

  return (
    <div className="-m-4 flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden text-slate-800 sm:-m-6 sm:h-[calc(100dvh-3.5rem)] lg:-m-8 lg:h-dvh">
      <header className="botflow-page-header !mx-0 !mt-0 mb-3 shrink-0">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm"
            aria-hidden="true"
          >
            <Headphones className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold tracking-tight text-slate-900">
              Hội thoại trực tiếp
            </h1>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Hỗ trợ khách hàng khi chatbot được yêu cầu chuyển nhân viên
            </p>
          </div>
        </div>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white md:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-b border-slate-200 md:border-b-0 md:border-r">
          <div className="grid grid-cols-2 border-b border-slate-100 p-1.5">
            <button
              type="button"
              onClick={() => setInboxView('active')}
              className={`rounded-md px-2 py-1.5 text-[11px] font-semibold ${
                inboxView === 'active'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-500'
              }`}
            >
              Đang hỗ trợ
            </button>
            <button
              type="button"
              onClick={() => setInboxView('history')}
              className={`rounded-md px-2 py-1.5 text-[11px] font-semibold ${
                inboxView === 'history'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-500'
              }`}
            >
              Lịch sử
            </button>
          </div>
          {loading ? (
            <p className="p-4 text-xs text-slate-500">Đang tải...</p>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Chưa có yêu cầu trò chuyện trực tiếp.
            </div>
          ) : (
            <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain">
              {conversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => {
                    keepAtBottomRef.current = true;
                    setSelectedId(conversation.id);
                  }}
                  className={`w-full px-3 py-3 text-left transition ${
                    selectedId === conversation.id
                      ? 'bg-blue-50'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {conversation.chatbotName}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    Khách: {conversation.visitorId}
                  </p>
                  {(conversation.unreadCount ?? 0) > 0 && inboxView === 'active' && (
                    <span className="mt-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {conversation.unreadCount} chưa đọc
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </aside>

        <section className="flex min-h-0 flex-col overflow-hidden">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-500">
              Chọn một hội thoại để bắt đầu hỗ trợ.
            </div>
          ) : (
            <>
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">{selected.chatbotName}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {selected.assignedName
                      ? `Nhân viên phụ trách: ${selected.assignedName}`
                      : 'Chưa có nhân viên phụ trách'}
                  </p>
                </div>
              </div>

              <div
                ref={messageScrollRef}
                onScroll={(event) => {
                  const element = event.currentTarget;
                  keepAtBottomRef.current =
                    element.scrollHeight - element.scrollTop - element.clientHeight < 80;
                }}
                className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain bg-slate-50/50 p-4"
              >
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${
                      message.role === 'human'
                        ? 'justify-end'
                        : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-[82%] rounded-lg px-3 py-2 text-xs ${
                        message.role === 'human'
                          ? 'bg-blue-600 text-white'
                          : message.role === 'assistant'
                            ? 'border border-slate-200 bg-white text-slate-800'
                            : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {message.role === 'human' && message.senderName && (
                        <p className="mb-1 text-[10px] font-semibold opacity-80">
                          {message.senderName}
                        </p>
                      )}
                      {message.content}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={sendReply} className="flex shrink-0 gap-2 border-t border-slate-100 bg-white p-3">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Nhập tin nhắn gửi khách hàng..."
                  disabled={selected.status === 'closed'}
                  readOnly={inboxView === 'history'}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={sending || !reply.trim() || selected.status === 'closed' || inboxView === 'history'}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  Gửi
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
