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
import { useAuth } from '../context/AuthContext';

const HYDROGEN_MODEL = 'gemini-4-hydrogen';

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

  // General form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [modelName, setModelName] = useState(HYDROGEN_MODEL);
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

  const loadChatbot = async () => {
    if (!id) return;
    try {
      const res = await apiFetch<any>(`/api/v1/chatbots/${id}`);
      const data: ChatbotDetail = res.chatbot || res.data || res;
      setBot(data);
      setName(data.name || '');
      setDescription(data.description || '');
      setSystemPrompt(data.systemPrompt || '');
      setModelName(HYDROGEN_MODEL);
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
    Promise.all([loadChatbot(), loadKnowledge(), loadDomains()]).finally(() =>
      setLoading(false)
    );
  }, [id, currentWorkspace?.id]);

  // Tự động làm mới trạng thái tài liệu khi worker đang xử lý embedding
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
          modelName: HYDROGEN_MODEL,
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

  const handleSendTestMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !inputMsg.trim() || streaming) return;

    const userText = inputMsg.trim();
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

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Đang tải dữ liệu chatbot" className="space-y-6 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-200" />
            <div className="space-y-2">
              <div className="h-5 w-48 bg-slate-200 rounded" />
              <div className="h-3 w-32 bg-slate-100 rounded" />
            </div>
          </div>
          <div className="h-8 w-28 bg-slate-200 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-96 bg-white rounded-xl border border-slate-200" />
          <div className="lg:col-span-5 h-96 bg-white rounded-xl border border-slate-200" />
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/"
            aria-label="Quay lại danh sách Chatbot"
            className="p-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 truncate">{bot?.name}</h1>
            <p className="text-xs font-mono text-slate-500 truncate">ID: {bot?.id}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDeleteBot}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          Xóa Chatbot
        </button>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Tabs & Configuration (7 cols) */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* Tab Switcher */}
          <div
            role="tablist"
            aria-label="Cấu hình Chatbot"
            className="flex gap-1 bg-slate-200/70 p-1 rounded-xl overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'knowledge'}
              onClick={() => setActiveTab('knowledge')}
              className={`flex-1 whitespace-nowrap py-2 px-3 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer ${
                activeTab === 'knowledge'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dữ liệu RAG ({documents.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'general'}
              onClick={() => setActiveTab('general')}
              className={`flex-1 whitespace-nowrap py-2 px-3 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer ${
                activeTab === 'general'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cấu hình AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'domains'}
              onClick={() => setActiveTab('domains')}
              className={`flex-1 whitespace-nowrap py-2 px-3 rounded-lg text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer ${
                activeTab === 'domains'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Domain Allowlist ({domains.length})
            </button>
          </div>

          {/* TAB 1: KNOWLEDGE BASE / RAG */}
          {activeTab === 'knowledge' && (
            <div role="tabpanel" className="space-y-5">
              <form
                onSubmit={handleIngestDocument}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    Nạp kiến thức mới cho AI
                  </h2>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 rounded-md px-2 py-1 hover:bg-blue-50 transition focus-within:ring-2 focus-within:ring-blue-500 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    Chọn file .txt / .md
                    <input
                      type="file"
                      accept=".txt,.md,.csv,.json"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div>
                  <label
                    htmlFor="rag-doc-title"
                    className="block text-xs font-medium text-slate-700 mb-1"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rag-doc-content"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Nội dung văn bản <span className="text-red-500" aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="rag-doc-content"
                    rows={6}
                    required
                    value={docContent}
                    onChange={(e) => setDocContent(e.target.value)}
                    placeholder="Dán nội dung FAQ, thông tin sản phẩm, quy trình hỗ trợ vào đây để AI học..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={uploadingDoc}
                  className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {uploadingDoc ? 'Đang vector hóa...' : 'Nạp vào Knowledge Base'}
                </button>
              </form>

              {/* Document List */}
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    Tài liệu đã nạp ({documents.length})
                  </h3>
                  <button
                    type="button"
                    onClick={loadKnowledge}
                    title="Làm mới trạng thái"
                    aria-label="Làm mới trạng thái tài liệu"
                    className="p-2 -mr-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {documents.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Chưa có tài liệu nào. Hãy thêm nội dung ở khung phía trên.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">
                              {doc.name || doc.filename || doc.title || 'Tài liệu'}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              {doc.status === 'error' || doc.status === 'failed' ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700">
                                  <AlertCircle className="w-3 h-3" aria-hidden="true" /> Lỗi xử lý
                                </span>
                              ) : doc.status === 'pending' || doc.status === 'processing' ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                                  <Clock className="w-3 h-3" aria-hidden="true" /> Đang tạo embedding...
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Sẵn sàng
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: GENERAL CONFIG */}
          {activeTab === 'general' && (
            <form
              role="tabpanel"
              onSubmit={handleSaveGeneral}
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
            >
              <div>
                <label
                  htmlFor="bot-general-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Tên hiển thị Chatbot <span className="text-red-500" aria-hidden="true">*</span>
                </label>
                <input
                  id="bot-general-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="bot-general-description"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Mô tả
                </label>
                <input
                  id="bot-general-description"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="bot-general-prompt"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  System Prompt (Chỉ thị hành vi)
                </label>
                <textarea
                  id="bot-general-prompt"
                  rows={5}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="bot-general-model"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Model AI
                  </label>
                  <select
                    id="bot-general-model"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <option value={HYDROGEN_MODEL}>{HYDROGEN_MODEL}</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="bot-general-temperature"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Temperature ({temperature})
                  </label>
                  <input
                    id="bot-general-temperature"
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                    className="w-full mt-2 accent-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </form>
          )}

          {/* TAB 3: DOMAIN ALLOWLIST */}
          {activeTab === 'domains' && (
            <div role="tabpanel" className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Tên miền được phép nhúng Widget
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Để trống danh sách nếu muốn cho phép mọi domain. Khi đã thêm domain, chỉ các
                  trang thuộc danh sách này mới gọi được chat API.
                </p>
              </div>

              <form onSubmit={handleAddDomain} className="flex flex-col sm:flex-row gap-2">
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
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={addingDomain}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 cursor-pointer shrink-0"
                >
                  Thêm
                </button>
              </form>

              <div className="divide-y divide-slate-100">
                {domains.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="inline-flex items-center gap-2 text-slate-800 font-mono text-xs min-w-0 break-all">
                      <Globe className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                      {item.domain}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveDomain(item.id)}
                      aria-label={`Xóa domain ${item.domain}`}
                      className="text-slate-500 hover:text-red-600 hover:bg-red-50 p-2 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Live Test Chat Sandbox (5 cols) */}
        <div className="lg:col-span-5 min-w-0">
          <div className="bg-white rounded-xl border border-slate-200 flex flex-col h-[520px] lg:h-[calc(100dvh-8rem)] max-h-[640px] overflow-hidden lg:sticky lg:top-6">
            <div className="px-4 py-3 bg-blue-600 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Bot className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">Test Chatbot Trực Tiếp</p>
                  <p className="text-[11px] text-blue-100 truncate">gemini-4-hydrogen · SSE + RAG</p>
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
                className="text-xs bg-blue-700 hover:bg-blue-800 text-white px-2.5 py-1.5 rounded-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer shrink-0"
              >
                Reset
              </button>
            </div>

            <div
              role="log"
              aria-live="polite"
              aria-label="Lịch sử hội thoại kiểm tra"
              className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50"
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                    }`}
                  >
                    {msg.content || (streaming ? '...' : '')}
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendTestMessage}
              className="p-3 bg-white border-t border-slate-200 flex gap-2"
            >
              <label htmlFor="test-chat-input" className="sr-only">
                Nhập câu hỏi kiểm tra bot
              </label>
              <input
                id="test-chat-input"
                type="text"
                value={inputMsg}
                onChange={(e) => setInputMsg(e.target.value)}
                placeholder="Nhập câu hỏi kiểm tra bot..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              />
              <button
                type="submit"
                disabled={streaming || !inputMsg.trim()}
                aria-label="Gửi tin nhắn kiểm tra"
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-3.5 py-2 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}