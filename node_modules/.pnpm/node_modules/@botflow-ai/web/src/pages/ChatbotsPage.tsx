import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Bot, Code2, Settings, Copy, Check, X, Loader2 } from 'lucide-react';
import { apiFetch, API_URL, WIDGET_URL } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export interface Chatbot {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  systemPrompt?: string;
  modelName?: string;
  createdAt?: string;
}

export function ChatbotsPage() {
  const { currentWorkspace } = useAuth();
  const [chatbots, setChatbots] = useState<Chatbot[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [embedBot, setEmbedBot] = useState<Chatbot | null>(null);
  const [copied, setCopied] = useState(false);

  // Create form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState(
    'Bạn là trợ lý AI hỗ trợ khách hàng chuyên nghiệp, trả lời ngắn gọn, chính xác dựa trên dữ liệu được cung cấp.'
  );
  const [creating, setCreating] = useState(false);

  const fetchChatbots = async () => {
    if (!currentWorkspace) return;
    setLoading(true);
    try {
      const res = await apiFetch<any>(
        `/api/v1/chatbots?workspaceId=${currentWorkspace.id}`
      );
      const list: Chatbot[] = Array.isArray(res)
        ? res
        : res.chatbots || res.data || [];
      setChatbots(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChatbots();
  }, [currentWorkspace?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWorkspace) return;
    setCreating(true);
    try {
      await apiFetch('/api/v1/chatbots', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: currentWorkspace.id,
          name,
          description,
          systemPrompt,
        }),
      });
      setName('');
      setDescription('');
      setShowCreateModal(false);
      await fetchChatbots();
    } catch (err: any) {
      alert(err.message || 'Không thể tạo chatbot');
    } finally {
      setCreating(false);
    }
  };

  const getEmbedSnippet = (botId: string) =>
    `<script src="${WIDGET_URL}/botflow-widget.iife.js" data-chatbot-id="${botId}" data-api-url="${API_URL}" async></script>`;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Danh sách Chatbot</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Quản lý trợ lý AI và lấy mã nhúng lên website của bạn
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Tạo Chatbot mới
        </button>
      </div>

      {/* Grid */}
      {loading ? (
        <div
          aria-busy="true"
          aria-label="Đang tải danh sách chatbot"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white rounded-xl border border-slate-200 p-5 h-44 animate-pulse flex flex-col justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-slate-200 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-slate-200 rounded w-2/3" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                </div>
              </div>
              <div className="h-8 bg-slate-100 rounded-lg" />
            </div>
          ))}
        </div>
      ) : chatbots.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 sm:p-12 text-center">
          <Bot className="w-10 h-10 text-slate-400 mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-800">
            Chưa có chatbot nào trong workspace này
          </h2>
          <p className="text-sm text-slate-500 mt-1 mb-4">
            Tạo chatbot đầu tiên để bắt đầu huấn luyện dữ liệu và nhúng lên web.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Tạo Chatbot ngay
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {chatbots.map((bot) => (
            <div
              key={bot.id}
              className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between hover:shadow-sm transition"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <Bot className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-semibold text-slate-900 truncate">{bot.name}</h2>
                      <p
                        title={bot.id}
                        className="text-[11px] font-mono text-slate-500 truncate"
                      >
                        {bot.id}
                      </p>
                    </div>
                  </div>
                </div>
                <p className="text-sm text-slate-600 mt-3 line-clamp-2 leading-relaxed">
                  {bot.description || 'Chưa có mô tả cho chatbot này.'}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2">
                <Link
                  to={`/chatbots/${bot.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 rounded-lg text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  Cấu hình & RAG
                </Link>
                <button
                  type="button"
                  onClick={() => setEmbedBot(bot)}
                  className="inline-flex items-center justify-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-2 rounded-lg text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Mã nhúng
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Chatbot Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-chatbot-title"
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 z-50"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 id="create-chatbot-title" className="text-lg font-bold text-slate-900">
                Tạo Chatbot mới
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Đóng hộp thoại"
                className="p-2 -mr-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label
                  htmlFor="create-bot-name"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Tên Chatbot <span className="text-red-500" aria-hidden="true">*</span>
                </label>
                <input
                  id="create-bot-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ví dụ: Trợ lý tư vấn bán hàng"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                />
              </div>
              <div>
                <label
                  htmlFor="create-bot-description"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Mô tả ngắn
                </label>
                <input
                  id="create-bot-description"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Hỗ trợ giải đáp chính sách & sản phẩm 24/7"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                />
              </div>
              <div>
                <label
                  htmlFor="create-bot-prompt"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  System Prompt (Vai trò AI)
                </label>
                <textarea
                  id="create-bot-prompt"
                  rows={3}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 cursor-pointer"
                >
                  {creating && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  {creating ? 'Đang tạo...' : 'Tạo Chatbot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Embed Code Modal */}
      {embedBot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="embed-modal-title"
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 z-50"
        >
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3 gap-3">
              <h2 id="embed-modal-title" className="text-lg font-bold text-slate-900 truncate">
                Nhúng "{embedBot.name}" lên Website
              </h2>
              <button
                type="button"
                onClick={() => setEmbedBot(null)}
                aria-label="Đóng hộp thoại"
                className="p-2 -mr-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-sm text-slate-600 mb-3">
              Dán đoạn mã sau vào trước thẻ đóng{' '}
              <code className="text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">&lt;/body&gt;</code>{' '}
              trên website của bạn:
            </p>
            <div className="bg-slate-900 text-slate-100 rounded-xl p-4 font-mono text-xs overflow-x-auto relative">
              <pre className="whitespace-pre-wrap break-all">
                {getEmbedSnippet(embedBot.id)}
              </pre>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 break-all">
                Chatbot ID: <strong className="text-slate-700 font-mono">{embedBot.id}</strong>
              </span>
              <button
                type="button"
                onClick={() => handleCopy(getEmbedSnippet(embedBot.id))}
                className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )}
                {copied ? 'Đã copy!' : 'Copy mã nhúng'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
