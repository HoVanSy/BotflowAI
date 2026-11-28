import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Save,
  Trash2,
  FileText,
  Plus,
  Globe,
  Send,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertCircle,
  Upload,
} from 'lucide-react';
import { apiFetch, API_URL } from '../lib/api';
import { fetchAiModels, type AiModelOption } from '../lib/models';
import { useAuth } from '../context/AuthContext';

interface ChatbotDetail {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  systemPrompt?: string;
  modelName?: string;
  temperature?: number;
}

interface KnowledgeDoc {
  id: string;
  name?: string;
  filename?: string;
  title?: string;
  status?: 'pending' | 'processing' | 'ready' | 'error' | string;
  createdAt?: string;
}

interface DomainItem {
  id: string;
  domain: string;
  createdAt?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export function ChatbotDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentWorkspace } = useAuth();

  const [activeTab, setActiveTab] = useState<'general' | 'knowledge' | 'domains'>('knowledge');
  const [bot, setBot] = useState<ChatbotDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // General form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [modelName, setModelName] = useState('');
  const [models, setModels] = useState<AiModelOption[]>([]);
  const [modelsError, setModelsError] = useState('');
  const [temperature, setTemperature] = useState(0.3);

  // Knowledge Base / RAG state
  const [kbId, setKbId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<KnowledgeDoc[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Domain Allowlist state
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [newDomain, setNewDomain] = useState('');
  const [addingDomain, setAddingDomain] = useState(false);

  // Live Test Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: 'Xin chào! Hãy hỏi tôi bất kỳ điều gì dựa trên dữ liệu bạn đã nạp.',
    },
  ]);
  const [inputMsg, setInputMsg] = useState('');
  const [streaming, setStreaming] = useState(false);
  const sessionIdRef = useRef(`dashboard-test-${Date.now()}`);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const getWorkspaceId = () =>
    currentWorkspace?.id ||
    bot?.workspaceId ||
    localStorage.getItem('botflow_workspace_id') ||
    '';

  const loadModels = async (): Promise<AiModelOption[]> => {
    try {
      const availableModels = await fetchAiModels();
      setModels(availableModels);
      setModelsError('');
      return availableModels;
    } catch (err) {
      console.error('Không thể tải danh sách model AI:', err);
      setModelsError(
        err instanceof Error ? err.message : 'Không thể tải danh sách model AI'
      );
      return [];
    }
  };

  const loadChatbot = async (availableModels: AiModelOption[] = models) => {
    if (!id) return;
    try {
      const res = await apiFetch<any>(`/api/v1/chatbots/${id}`);
      const data: ChatbotDetail = res.chatbot || res.data || res;
      setBot(data);
      setName(data.name || '');
      setDescription(data.description || '');
      setSystemPrompt(data.systemPrompt || '');
      setModelName(
        availableModels.find((model) => model.id === data.modelName)?.id ||
          availableModels[0]?.id ||
          data.modelName ||
          ''
      );
      setTemperature(data.temperature ?? 0.3);
    } catch (err: any) {
      alert(err.message || 'Không tìm thấy chatbot');
      navigate('/');
    }
  };

  const loadKnowledge = async () => {
    if (!id) return;
    const wsId = getWorkspaceId();
    if (!wsId) return;

    try {
      const basesRes = await apiFetch<any>(
        `/api/v1/knowledge/bases?workspaceId=${wsId}&chatbotId=${id}`
      );
      const bases = basesRes?.knowledgeBases || [];
      const currentKbId = bases[0]?.id || null;
      setKbId(currentKbId);

      if (!currentKbId) {
        setDocuments([]);
        return;
      }

      const docsRes = await apiFetch<any>(
        `/api/v1/knowledge/documents?workspaceId=${wsId}&knowledgeBaseId=${currentKbId}`
      );
      setDocuments(docsRes?.documents || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadDomains = async () => {
    if (!id) return;
    try {
      const res = await apiFetch<any>(`/api/v1/chatbots/${id}/domains`);
      const list: DomainItem[] = Array.isArray(res)
        ? res
        : res.domains || res.data || [];
      setDomains(list);
    } catch {
      // Bỏ qua nếu chưa có domain nào
    }
  };

  useEffect(() => {
    setLoading(true);
    const loadPage = async () => {
      const availableModels = await loadModels();
      await Promise.all([
        loadChatbot(availableModels),
        loadKnowledge(),
        loadDomains(),
      ]);
    };
    loadPage().finally(() => setLoading(false));
  }, [id, currentWorkspace?.id]);

  useEffect(() => {
    const hasPending = documents.some(
      (d) => d.status === 'pending' || d.status === 'processing'
    );
    if (!hasPending) return;

    const timer = setInterval(() => {
      loadKnowledge();
    }, 3000);
    return () => clearInterval(timer);
  }, [documents, bot?.workspaceId, currentWorkspace?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSaving(true);
    try {
      await apiFetch(`/api/v1/chatbots/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          description,
          systemPrompt,
          ...(modelName ? { modelName } : {}),
          temperature: Number(temperature),
        }),
      });
      alert('Đã lưu cấu hình chatbot!');
      await loadChatbot();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi lưu cấu hình');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBot = async () => {
    if (!id || !confirm('Bạn chắc chắn muốn xóa chatbot này?')) return;
    try {
      await apiFetch(`/api/v1/chatbots/${id}`, { method: 'DELETE' });
      navigate('/');
    } catch (err: any) {
      alert(err.message || 'Không thể xóa chatbot');
    }
  };

  const handleIngestDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    const wsId = getWorkspaceId();
    if (!id || !wsId || !docTitle.trim() || !docContent.trim()) return;

    setUploadingDoc(true);
    try {
      let activeKbId = kbId;
      if (!activeKbId) {
        const kbRes = await apiFetch<any>('/api/v1/knowledge/bases', {
          method: 'POST',
          body: JSON.stringify({
            workspaceId: wsId,
            chatbotId: id,
            name: `Knowledge Base - ${name || 'Default'}`,
          }),
        });
        activeKbId = kbRes?.knowledgeBase?.id || kbRes?.id || null;
        if (!activeKbId) {
          throw new Error('Không tạo được Knowledge Base');
        }
        setKbId(activeKbId);
      }

      await apiFetch('/api/v1/knowledge/documents/text', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: wsId,
          chatbotId: id,
          knowledgeBaseId: activeKbId,
          filename: docTitle.trim(),
          content: docContent.trim(),
        }),
      });

      setDocTitle('');
      setDocContent('');
      await loadKnowledge();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi nạp tài liệu huấn luyện');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setDocTitle(file.name);
    setDocContent(text);
    e.target.value = '';
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !newDomain.trim()) return;
    setAddingDomain(true);
    try {
      await apiFetch(`/api/v1/chatbots/${id}/domains`, {
        method: 'POST',
        body: JSON.stringify({ domain: newDomain.trim() }),
      });
      setNewDomain('');
      await loadDomains();
    } catch (err: any) {
      alert(err.message || 'Không thể thêm domain');
    } finally {
      setAddingDomain(false);
    }
  };

  const handleRemoveDomain = async (domainId: string) => {
    if (!id) return;
    try {
      await apiFetch(`/api/v1/chatbots/${id}/domains/${domainId}`, {
        method: 'DELETE',
      });
      await loadDomains();
    } catch (err: any) {
      alert(err.message || 'Không thể xóa domain');
    }
  };

  const sendMessage = async (textToSend: string) => {
    if (!id || !textToSend.trim() || streaming) return;

    const userText = textToSend.trim();
    setInputMsg('');
    setStreaming(true);

    const userMsgId = `u-${Date.now()}`;
    const assistantMsgId = `a-${Date.now() + 1}`;

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', content: userText },
      { id: assistantMsgId, role: 'assistant', content: '' },
    ]);

    try {
      const response = await fetch(`${API_URL}/api/v1/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatbotId: id,
          message: userText,
          sessionId: sessionIdRef.current,
        }),
      });

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || `Lỗi HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let assistantText = '';
      let currentEvent = 'message';

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) {
          currentEvent = 'message';
          return;
        }
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
          return;
        }
        if (!line.startsWith('data:')) return;

        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') return;

        let parsed: any;
        try {
          parsed = JSON.parse(payload);
        } catch {
          if (currentEvent === 'message' || currentEvent === 'token') {
            assistantText += payload;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: assistantText } : m
              )
            );
          }
          return;
        }

        if (currentEvent === 'error') {
          throw new Error(parsed.message || 'Lỗi xử lý từ server AI');
        }
        if (currentEvent === 'done') {
          return;
        }

        const chunk =
          parsed.text ?? parsed.token ?? parsed.delta ?? parsed.content ?? '';
        if (chunk) {
          assistantText += chunk;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, content: assistantText } : m
            )
          );
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          processLine(rawLine);
        }
      }

      if (buffer.trim()) {
        processLine(buffer);
      }

      if (!assistantText.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content:
                    'Không nhận được nội dung phản hồi từ gemini-4-hydrogen. Hãy kiểm tra lại API key hoặc terminal API.',
                }
              : m
          )
        );
      }
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? { ...m, content: `Lỗi: ${err.message || 'Không thể kết nối AI'}` }
            : m
        )
      );
    } finally {
      setStreaming(false);
    }
  };

  const handleSendTestMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessage(inputMsg);
  };

  const handleCopyBotId = () => {
    if (!bot?.id) return;
    navigator.clipboard.writeText(bot.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const readyDocsCount = documents.filter(
    (d) =>
      d.status !== 'pending' &&
      d.status !== 'processing' &&
      d.status !== 'error' &&
      d.status !== 'failed'
  ).length;

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Đang tải dữ liệu chatbot" className="botflow-page animate-pulse">
        <div className="botflow-page-header">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-slate-200" />
            <div className="w-9 h-9 rounded-xl bg-slate-200" />
            <div className="space-y-1.5">
              <div className="h-4 w-40 bg-slate-200 rounded" />
              <div className="h-3 w-28 bg-slate-100 rounded" />
            </div>
          </div>
          <div className="h-8 w-24 bg-slate-200 rounded-lg" />
        </div>
        <div className="botflow-detail-grid">
          <div className="h-80 bg-white rounded-xl border border-slate-200" />
          <div className="h-80 bg-white rounded-xl border border-slate-200" />
        </div>
      </div>
    );
  }

  return (
    <div className="text-slate-800 antialiased botflow-page botflow-detail-page">
      {/* Compact Header */}
      <header className="botflow-page-header">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/"
            aria-label="Quay lại danh sách"
            className="w-8 h-8 border border-slate-200 rounded-lg flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50/60 transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </Link>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-600 to-blue-400 flex items-center justify-center text-white shadow-xs">
                <Bot className="w-5 h-5" aria-hidden="true" />
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
                  {bot?.name}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                <button
                  type="button"
                  onClick={handleCopyBotId}
                  title="Nhấn để sao chép ID"
                  className="font-mono text-slate-400 hover:text-blue-600 flex items-center gap-1 transition cursor-pointer"
                >
                  <span>ID: {bot?.id}</span>
                  {copiedId && (
                    <span className="text-emerald-600 font-sans font-semibold">(Đã copy)</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDeleteBot}
            className="botflow-danger-button cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Xóa Chatbot</span>
          </button>
        </div>
      </header>

      {/* Page sections */}
      <div className="botflow-page-toolbar">
        <div
          role="tablist"
          aria-label={`Cấu hình Chatbot. ${readyDocsCount}/${documents.length} tài liệu sẵn sàng`}
          className="botflow-settings-tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'knowledge'}
            onClick={() => setActiveTab('knowledge')}
            className={`botflow-settings-tab ${
              activeTab === 'knowledge'
                ? 'bg-white text-blue-700 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText
              className={`w-3.5 h-3.5 ${
                activeTab === 'knowledge' ? 'text-blue-600' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span>Dữ liệu RAG ({documents.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            onClick={() => setActiveTab('general')}
            className={`botflow-settings-tab ${
              activeTab === 'general'
                ? 'bg-white text-blue-700 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bot
              className={`w-3.5 h-3.5 ${
                activeTab === 'general' ? 'text-blue-600' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span>Cấu hình AI</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'domains'}
            onClick={() => setActiveTab('domains')}
            className={`botflow-settings-tab ${
              activeTab === 'domains'
                ? 'bg-white text-blue-700 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe
              className={`w-3.5 h-3.5 ${
                activeTab === 'domains' ? 'text-blue-600' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span>Domain Allowlist ({domains.length})</span>
          </button>
        </div>

      </div>

      {/* Main 2-column grid (tighter gap-5) */}
      <div className="botflow-detail-grid">
        {/* CỘT TRÁI (7 CỘT) */}
        <div className="botflow-detail-content space-y-4">
          {/* TAB 1: KNOWLEDGE BASE / RAG */}
          {activeTab === 'knowledge' && (
            <div role="tabpanel" className="space-y-4">
              {/* Card Nạp kiến thức gọn gàng */}
              <section className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Nạp thêm kiến thức cho AI
                      </h2>
                    </div>
                  </div>

                  {/* Nút chọn file nhanh dạng inline dropzone */}
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-blue-700 text-[11px] font-semibold transition cursor-pointer">
                    <Upload className="w-3 h-3" aria-hidden="true" />
                    <span>Chọn tệp</span>
                    <input
                      type="file"
                      accept=".txt,.md,.csv,.json"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                <form onSubmit={handleIngestDocument} className="mt-3.5 space-y-3">
                  <div>
                    <label
                      htmlFor="rag-doc-title"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Tiêu đề tài liệu <span className="text-red-500" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="rag-doc-title"
                      type="text"
                      required
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="Ví dụ: Bảng giá, Tính năng & FAQ - BotFlow AI 2026"
                      className="w-full text-xs sm:text-sm rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none placeholder:text-slate-400 py-2 px-3 transition bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="rag-doc-content"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Nội dung văn bản <span className="text-red-500" aria-hidden="true">*</span>
                    </label>
                    <textarea
                      id="rag-doc-content"
                      rows={4}
                      required
                      value={docContent}
                      onChange={(e) => setDocContent(e.target.value)}
                      placeholder="Dán nội dung FAQ, thông tin sản phẩm, quy trình hỗ trợ vào đây để AI học..."
                      className="w-full text-xs sm:text-sm rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none placeholder:text-slate-400 p-2.5 transition resize-y bg-white"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-slate-400">
                      Tự động chia chunk & lập chỉ mục vector
                    </span>
                    <button
                      type="submit"
                      disabled={uploadingDoc}
                      className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-xs transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{uploadingDoc ? 'Đang xử lý...' : 'Nạp vào Knowledge Base'}</span>
                    </button>
                  </div>
                </form>
              </section>

              {/* Card Danh sách tài liệu đã nạp */}
              <section className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Tài liệu đã nạp ({documents.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={loadKnowledge}
                    title="Làm mới trạng thái"
                    aria-label="Làm mới trạng thái tài liệu"
                    className="p-1.5 text-slate-500 hover:text-blue-600 rounded-lg hover:bg-blue-50 border border-slate-200 transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {documents.length === 0 ? (
                  <p className="text-xs text-slate-500 py-5 text-center">
                    Chưa có tài liệu nào. Hãy nạp nội dung ở khung phía trên.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 mt-1">
                    {documents.map((doc) => {
                      const isError = doc.status === 'error' || doc.status === 'failed';
                      const isPending =
                        doc.status === 'pending' || doc.status === 'processing';
                      return (
                        <div
                          key={doc.id}
                          className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 -mx-1.5 px-2 rounded-lg transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                                isError
                                  ? 'bg-red-50 text-red-600 border-red-100'
                                  : isPending
                                  ? 'bg-amber-50 text-amber-600 border-amber-100'
                                  : 'bg-blue-50 text-blue-600 border-blue-100'
                              }`}
                            >
                              <FileText className="w-4 h-4" aria-hidden="true" />
                            </div>
                            <p className="text-xs sm:text-sm font-medium text-slate-900 truncate">
                              {doc.name || doc.filename || doc.title || 'Tài liệu'}
                            </p>
                          </div>

                          <div className="shrink-0">
                            {isError ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 inline-flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" aria-hidden="true" /> Lỗi
                              </span>
                            ) : isPending ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" aria-hidden="true" /> Đang nạp...
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Sẵn sàng
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: GENERAL CONFIG */}
          {activeTab === 'general' && (
            <form
              role="tabpanel"
              onSubmit={handleSaveGeneral}
              className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3.5"
            >
              <div className="pb-2.5 border-b border-slate-100 flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Bot className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="text-sm font-bold text-slate-900">
                  Cấu hình tính cách & Mô hình AI
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="bot-general-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Tên Chatbot <span className="text-red-500" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="bot-general-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="bot-general-description"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Mô tả ngắn
                  </label>
                  <input
                    id="bot-general-description"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="bot-general-prompt"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  System Prompt (Chỉ thị hành vi)
                </label>
                <textarea
                  id="bot-general-prompt"
                  rows={4}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none transition leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/70 p-3 rounded-lg border border-slate-200/70">
                <div>
                  <label
                    htmlFor="bot-general-model"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Model AI
                  </label>
                  <select
                    id="bot-general-model"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                  >
                    {!models.some((model) => model.id === modelName) && modelName && (
                      <option value={modelName}>{modelName}</option>
                    )}
                    {models.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.displayName}
                      </option>
                    ))}
                  </select>
                  {modelsError && (
                    <p className="mt-1 text-[11px] text-red-600" role="alert">
                      {modelsError}
                    </p>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="bot-general-temperature"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Temperature
                    </label>
                    <span className="font-mono text-xs font-bold text-blue-600">
                      {temperature}
                    </span>
                  </div>
                  <input
                    id="bot-general-temperature"
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                    className="w-full mt-1.5 accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-xs transition cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: DOMAIN ALLOWLIST */}
          {activeTab === 'domains' && (
            <div
              role="tabpanel"
              className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3.5"
            >
              <div className="pb-2.5 border-b border-slate-100 flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Globe className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Tên miền được phép nhúng Widget
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Để trống nếu cho phép mọi website nhúng widget
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddDomain} className="flex gap-2">
                <label htmlFor="new-domain-input" className="sr-only">
                  Tên miền mới
                </label>
                <input
                  id="new-domain-input"
                  type="text"
                  required
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="Ví dụ: localhost:5174 hoặc shopcuaban.vn"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none transition"
                />
                <button
                  type="submit"
                  disabled={addingDomain}
                  className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thêm</span>
                </button>
              </form>

              {domains.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                  Chưa giới hạn tên miền nào.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {domains.map((item) => (
                    <div
                      key={item.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50/70 -mx-1.5 px-2 rounded-lg transition"
                    >
                      <span className="inline-flex items-center gap-2 text-slate-800 font-mono min-w-0 break-all">
                        <Globe className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                        {item.domain}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDomain(item.id)}
                        aria-label={`Xóa domain ${item.domain}`}
                        className="text-slate-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* CỘT PHẢI: LIVE TEST CHAT SANDBOX (5 CỘT - GỌN HƠN) */}
        <div className="botflow-live-preview">
          <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-md shadow-slate-200/40 flex flex-col">
            {/* Header gọn */}
            <div className="bg-white px-4 py-2.5 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                    <Bot className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-emerald-500 border-2 border-white rounded-full" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                          Test Chatbot Trực Tiếp
                    </h3>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      Live
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate">
                    {modelName || 'AI Model'} • SSE + RAG
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  sessionIdRef.current = `dashboard-test-${Date.now()}`;
                  setMessages([
                    {
                      id: 'reset',
                      role: 'assistant',
                      content: 'Đã làm mới phiên hội thoại. Bạn hãy đặt câu hỏi mới!',
                    },
                  ]);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer shrink-0"
                title="Làm mới hội thoại"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            {/* Khu vực tin nhắn */}
            <div
              role="log"
              aria-live="polite"
              aria-label="Lịch sử hội thoại kiểm tra"
              className="flex-1 p-3.5 overflow-y-auto space-y-3 bg-slate-50/50"
            >
              {messages.map((msg, idx) => (
                <div key={msg.id}>
                  {msg.role === 'user' ? (
                    <div className="flex items-start justify-end">
                      <div className="max-w-[85%] bg-blue-600 text-white rounded-xl rounded-tr-xs px-3 py-2 text-xs leading-relaxed shadow-xs whitespace-pre-wrap break-words">
                        {msg.content}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                        <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                      <div className="max-w-[85%] space-y-2">
                        <div className="bg-white border border-slate-200/80 rounded-xl rounded-tl-xs p-2.5 text-xs text-slate-800 leading-relaxed shadow-xs whitespace-pre-wrap break-words">
                          {msg.content || (streaming ? '...' : '')}
                        </div>

                        {idx === 0 && messages.length === 1 && (
                          <div className="flex flex-wrap gap-1">
                            {[
                              'Tóm tắt nội dung tài liệu?',
                              'Chính sách hỗ trợ?',
                              'Tính năng nổi bật?',
                            ].map((sample) => (
                              <button
                                key={sample}
                                type="button"
                                disabled={streaming}
                                onClick={() => sendMessage(sample)}
                                className="px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-blue-500 hover:text-blue-600 text-slate-600 text-[10px] font-medium transition cursor-pointer"
                              >
                                {sample}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Thanh nhập liệu */}
            <form
              onSubmit={handleSendTestMessage}
              className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-1.5 shrink-0"
            >
              <label htmlFor="test-chat-input" className="sr-only">
                Nhập câu hỏi kiểm tra bot
              </label>
              <input
                id="test-chat-input"
                type="text"
                value={inputMsg}
                onChange={(e) => setInputMsg(e.target.value)}
                placeholder="Hỏi thử về tài liệu đã nạp..."
                className="flex-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none py-2 px-3 placeholder:text-slate-400 transition"
              />
              <button
                type="submit"
                disabled={streaming || !inputMsg.trim()}
                aria-label="Gửi tin nhắn thử nghiệm"
                className="w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}