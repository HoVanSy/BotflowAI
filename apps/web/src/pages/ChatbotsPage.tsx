import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Bot, Code2, Settings, Copy, Check, X, Loader2 } from 'lucide-react';
import { apiFetch, API_URL, WIDGET_URL } from '../lib/api';
import { fetchAiModels, getModelDisplayName, type AiModelOption } from '../lib/models';
import { useAuth } from '../context/AuthContext';

export interface Chatbot {
  id: string;
  workspaceId: string;
  createdBy?: string;
  name: string;
  description?: string;
  systemPrompt?: string;
  modelName?: string;
  createdAt?: string;
}

export function ChatbotsPage() {
  const { currentWorkspace } = useAuth();
  const canEditChatbots =
    currentWorkspace?.role === 'owner' ||
    currentWorkspace?.role === 'admin' ||
    currentWorkspace?.role === 'editor';
  const [chatbots, setChatbots] = useState<Chatbot[]>([]);
  const [models, setModels] = useState<AiModelOption[]>([]);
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

  useEffect(() => {
    fetchAiModels()
      .then(setModels)
      .catch((err) => console.error('Không thể tải danh sách model AI:', err));
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditChatbots) {
      alert('Tài khoản Member không có quyền tạo hoặc chỉnh sửa Chatbot.');
      return;
    }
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
    `<script type="module" src="${WIDGET_URL}/botflow-widget.iife.js" data-chatbot-id="${botId}" data-api-url="${API_URL}" async></script>`;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="text-[#0f172a] antialiased">
      <div className="botflow-page botflow-list-page">
        {/* Header Bar */}
        <header className="botflow-page-header">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm"
              aria-hidden="true"
            >
              <Bot className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] font-bold tracking-tight text-slate-900">
                Danh sách chatbot
              </h1>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Quản lý trợ lý AI, cấu hình luồng RAG và lấy mã nhúng lên website của bạn
              </p>
            </div>
          </div>

          {canEditChatbots && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tạo Chatbot mới</span>
            </button>
          )}
        </header>

        {/* Grid */}
        {loading ? (
          <div
            aria-busy="true"
            aria-label="Đang tải danh sách chatbot"
            className="botflow-card-grid py-3"
          >
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white rounded-xl border border-[#e2e8f0] p-4 h-48 animate-pulse flex flex-col justify-between shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
                  <div className="flex items-center gap-2.5 flex-1">
                    <div className="w-7 h-7 rounded-md bg-[#f1f5f9] shrink-0" />
                    <div className="h-4 bg-[#f1f5f9] rounded w-1/2" />
                  </div>
                  <div className="h-4 bg-[#eff6ff] rounded w-14" />
                </div>
                <div className="space-y-2 my-2">
                  <div className="h-3 bg-[#f1f5f9] rounded w-full" />
                  <div className="h-3 bg-[#f1f5f9] rounded w-3/4" />
                </div>
                <div className="h-8 bg-[#f1f5f9] rounded-lg" />
              </div>
            ))}
          </div>
        ) : chatbots.length === 0 ? (
          <div className="botflow-empty-state bg-white/95 backdrop-blur-sm border border-dashed border-[#cbd5e1] rounded-xl p-8 sm:p-12 text-center shadow-sm max-w-xl mx-auto">
            <div className="w-11 h-11 rounded-xl bg-[#eff6ff] text-[#2563eb] border border-[#2563eb]/20 flex items-center justify-center mx-auto mb-3">
              <Bot className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="text-sm font-semibold text-[#0f172a]">
              Chưa có chatbot nào trong workspace này
            </h2>
            <p className="text-xs text-[#64748b] mt-1 mb-5 max-w-sm mx-auto leading-relaxed">
              Tạo chatbot đầu tiên để thiết lập prompt, huấn luyện dữ liệu RAG và nhúng lên website.
            </p>
            {canEditChatbots && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] focus-visible:ring-offset-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tạo Chatbot ngay</span>
              </button>
            )}
          </div>
        ) : (
          <div className="botflow-card-grid py-3">
            {chatbots.map((bot) => (
              <div
                key={bot.id}
                className="group bg-white rounded-xl border border-[#e2e8f0] hover:border-[#2563eb]/50 shadow-sm hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
              >
                <div>
                  {/* Node-style Card Header */}
                  <div className="px-4 py-3 border-b border-[#e2e8f0] flex items-center justify-between gap-2 bg-white">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-md bg-[#eff6ff] text-[#2563eb] flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <Bot className="w-4 h-4" />
                      </span>
                      <h2 className="font-semibold text-xs sm:text-sm text-[#0f172a] truncate">
                        {bot.name}
                      </h2>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#eff6ff] text-[#2563eb] font-medium shrink-0">
                      {getModelDisplayName(models, bot.modelName)}
                    </span>
                  </div>

                  {/* Node-style Card Body */}
                  <div className="p-4 space-y-3">
                    <p className="text-xs text-[#64748b] line-clamp-2 leading-relaxed min-h-10">
                      {bot.description || 'Chưa có mô tả cho chatbot này.'}
                    </p>

                    {/* Metadata Box */}
                    <div className="bg-[#f8fafc] px-2.5 py-2 rounded-lg border border-[#e2e8f0]/80 flex items-center justify-between gap-2 font-mono text-[10px] text-[#64748b]">
                      
                      <span
                        title={bot.id}
                        className="text-[#0f172a] font-medium truncate"
                      >
                        {bot.id}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-4 py-3 bg-[#f8fafc]/60 border-t border-[#e2e8f0] flex items-center gap-2">
                  <Link
                    to={`/chatbots/${bot.id}`}
                    className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 whitespace-nowrap overflow-hidden bg-white hover:bg-[#f1f5f9] text-[#0f172a] border border-[#e2e8f0] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#2563eb] shrink-0" aria-hidden="true" />
                    <span className="truncate">Cấu hình</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setEmbedBot(bot)}
                    className="inline-flex items-center justify-center gap-1.5 bg-[#eff6ff] hover:bg-[#2563eb] text-[#2563eb] hover:text-white border border-[#2563eb]/20 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mã nhúng</span>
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
            className="fixed inset-0 bg-[#0f172a]/40 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
          >
            <div className="bg-white rounded-xl border border-[#e2e8f0] max-w-lg w-full shadow-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#e2e8f0] flex items-center justify-between bg-white">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-md bg-[#eff6ff] text-[#2563eb] flex items-center justify-center">
                    <Bot className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2
                      id="create-chatbot-title"
                      className="text-sm font-bold text-[#0f172a]"
                    >
                      Tạo Chatbot mới
                    </h2>
                    <p className="text-[11px] text-[#64748b]">
                      Khởi tạo trợ lý AI mới trong workspace hiện tại
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 rounded-lg text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="p-5 space-y-4">
                <div>
                  <label
                    htmlFor="create-bot-name"
                    className="block text-xs font-medium text-[#0f172a] mb-1.5"
                  >
                    Tên Chatbot <span className="text-red-500" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="create-bot-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: Customer Support Concierge"
                    className="w-full rounded-lg bg-[#f8fafc] border border-[#e2e8f0] px-3 py-2 text-xs text-[#0f172a] placeholder:text-[#94a3b8] focus:bg-white focus:border-[#2563eb] focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-bot-description"
                    className="block text-xs font-medium text-[#0f172a] mb-1.5"
                  >
                    Mô tả ngắn
                  </label>
                  <input
                    id="create-bot-description"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Hỗ trợ giải đáp chính sách & sản phẩm 24/7"
                    className="w-full rounded-lg bg-[#f8fafc] border border-[#e2e8f0] px-3 py-2 text-xs text-[#0f172a] placeholder:text-[#94a3b8] focus:bg-white focus:border-[#2563eb] focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="create-bot-prompt"
                      className="block text-xs font-medium text-[#0f172a]"
                    >
                      System Prompt (Vai trò AI)
                    </label>
                  </div>
                  <div className="border border-[#e2e8f0] rounded-lg overflow-hidden focus-within:border-[#2563eb] transition-all">
                    <div className="bg-[#f8fafc] px-3 py-1.5 border-b border-[#e2e8f0] flex items-center justify-between text-[11px] text-[#64748b] font-mono">
                      <span>system_instruction.txt</span>
                      <span className="text-[#10b981] text-[10px]">Ready</span>
                    </div>
                    <textarea
                      id="create-bot-prompt"
                      rows={4}
                      value={systemPrompt}
                      onChange={(e) => setSystemPrompt(e.target.value)}
                      className="w-full p-2.5 font-mono text-xs leading-relaxed text-[#0f172a] bg-white focus:outline-none resize-none border-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#e2e8f0]">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-3.5 py-2 rounded-lg border border-[#e2e8f0] text-xs font-semibold text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9] transition cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center gap-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all shadow-sm cursor-pointer"
                  >
                    {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>{creating ? 'Đang tạo...' : 'Tạo Chatbot'}</span>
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
            className="fixed inset-0 bg-[#0f172a]/40 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
          >
            <div className="bg-white rounded-xl border border-[#e2e8f0] max-w-xl w-full shadow-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#e2e8f0] flex items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-md bg-[#eff6ff] text-[#2563eb] flex items-center justify-center shrink-0">
                    <Code2 className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <h2
                    id="embed-modal-title"
                    className="text-sm font-bold text-[#0f172a] truncate"
                  >
                    Nhúng "{embedBot.name}" lên Website
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setEmbedBot(null)}
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 rounded-lg text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9] transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-5">
                <p className="text-xs text-[#64748b] mb-3 leading-relaxed">
                  Dán đoạn mã sau vào trước thẻ đóng{' '}
                  <code className="text-[#2563eb] bg-[#eff6ff] border border-[#2563eb]/20 px-1.5 py-0.5 rounded font-mono text-[11px]">
                    &lt;/body&gt;
                  </code>{' '}
                  trên website của bạn:
                </p>

                <div className="border border-[#e2e8f0] rounded-xl overflow-hidden">
                  <div className="bg-[#f8fafc] px-3.5 py-1.5 border-b border-[#e2e8f0] flex items-center justify-between text-[11px] font-mono text-[#64748b]">
                    <span>embed-snippet.html</span>
                    <span className="text-[#10b981] text-[10px]">Async IIFE</span>
                  </div>
                  <div className="bg-[#0f172a] text-[#f8fafc] p-4 font-mono text-xs overflow-x-auto">
                    <pre className="whitespace-pre-wrap break-all leading-relaxed">
                      {getEmbedSnippet(embedBot.id)}
                    </pre>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-[#64748b] break-all">
                    Chatbot ID:{' '}
                    <strong className="text-[#0f172a] font-mono bg-[#f1f5f9] px-1.5 py-0.5 rounded">
                      {embedBot.id}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(getEmbedSnippet(embedBot.id))}
                    className="inline-flex items-center gap-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white px-3.5 py-2 rounded-lg text-xs font-semibold transition-all shadow-sm cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{copied ? 'Đã copy!' : 'Copy mã nhúng'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}