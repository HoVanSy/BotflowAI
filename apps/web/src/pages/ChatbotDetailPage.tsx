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
  Copy,
  Check,
  MessageSquare,
  MessageCircle,
  Headphones,
  Sparkles,
  X,
  KeyRound,
} from 'lucide-react';
import { apiFetch, API_URL } from '../lib/api';
import { fetchAiModels, type AiModelOption } from '../lib/models';
import { useAuth } from '../context/AuthContext';

interface WidgetConfig {
  themeColor: string;
  position: 'bottom-right' | 'bottom-left';
  launcherIcon: LauncherIcon;
  botTitle: string;
  welcomeMessage: string;
  placeholder: string;
  showBranding: boolean;
}

const launcherIconOptions = [
  { id: 'chat', label: 'Tin nhắn', Icon: MessageCircle },
  { id: 'bot', label: 'Robot', Icon: Bot },
  { id: 'headphones', label: 'Hỗ trợ', Icon: Headphones },
  { id: 'sparkles', label: 'Lấp lánh', Icon: Sparkles },
] as const;

type LauncherIcon = (typeof launcherIconOptions)[number]['id'];

function isLauncherIcon(value: unknown): value is LauncherIcon {
  return launcherIconOptions.some((option) => option.id === value);
}

interface ChatbotDetail {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  systemPrompt?: string;
  modelName?: string;
  temperature?: number;
  widgetConfig?: Partial<WidgetConfig>;
}

interface KnowledgeDoc {
  id: string;
  name?: string;
  filename?: string;
  title?: string;
  sourceUrl?: string | null;
  errorMessage?: string | null;
  status?: 'pending' | 'processing' | 'ready' | 'error' | string;
  createdAt?: string;
}

interface ChatbotApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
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

  const [activeTab, setActiveTab] = useState<
    'general' | 'knowledge' | 'domains' | 'widget' | 'api'
  >('knowledge');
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

  // Widget customization state
  const [widgetConfig, setWidgetConfig] = useState<WidgetConfig>({
    themeColor: '#2563eb',
    position: 'bottom-right',
    launcherIcon: 'chat',
    botTitle: '',
    welcomeMessage: 'Xin chào! Tôi có thể giúp gì cho bạn?',
    placeholder: 'Nhập câu hỏi của bạn...',
    showBranding: true,
  });
  const [savingWidget, setSavingWidget] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  // Knowledge Base / RAG state
  const [kbId, setKbId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<KnowledgeDoc[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [crawlingWebsite, setCrawlingWebsite] = useState(false);
  const [websiteStatus, setWebsiteStatus] = useState('');

  // API key management
  const [apiKeys, setApiKeys] = useState<ChatbotApiKey[]>([]);
  const [apiKeyName, setApiKeyName] = useState('');
  const [creatingApiKey, setCreatingApiKey] = useState(false);
  const [newApiKeySecret, setNewApiKeySecret] = useState('');
  const [copiedApiKey, setCopiedApiKey] = useState(false);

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
  const canManageApiKeys = ['owner', 'admin'].includes(currentWorkspace?.role ?? '');
  const apiAccessEnabled = ['edition', 'premium'].includes(
    currentWorkspace?.plan?.toLowerCase() ?? ''
  );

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

      const wc = data.widgetConfig || {};
      setWidgetConfig({
        themeColor: wc.themeColor || '#2563eb',
        position: wc.position === 'bottom-left' ? 'bottom-left' : 'bottom-right',
        launcherIcon: isLauncherIcon(wc.launcherIcon) ? wc.launcherIcon : 'chat',
        botTitle: wc.botTitle || data.name || 'BotFlow Assistant',
        welcomeMessage:
          wc.welcomeMessage ||
          `Xin chào! Tôi là ${data.name || 'trợ lý AI'}. Tôi có thể giúp gì cho bạn?`,
        placeholder: wc.placeholder || 'Nhập câu hỏi của bạn...',
        showBranding: wc.showBranding !== false,
      });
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

  const loadApiKeys = async () => {
    if (!id || !getWorkspaceId() || !['owner', 'admin'].includes(currentWorkspace?.role ?? '')) {
      setApiKeys([]);
      return;
    }

    try {
      const wsId = getWorkspaceId();
      const res = await apiFetch<{ apiKeys: ChatbotApiKey[] }>(
        `/api/v1/chatbots/${id}/api-keys?workspaceId=${wsId}`
      );
      setApiKeys(res.apiKeys || []);
    } catch (err) {
      console.error(err);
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
        loadApiKeys(),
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

  const handleSaveWidget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSavingWidget(true);
    try {
      await apiFetch(`/api/v1/chatbots/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          widgetConfig,
        }),
      });
      alert('Đã lưu giao diện Widget!');
      await loadChatbot();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi lưu giao diện Widget');
    } finally {
      setSavingWidget(false);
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

  const ensureKnowledgeBase = async (workspaceId: string): Promise<string> => {
    if (kbId) return kbId;
    if (!id) throw new Error('Không tìm thấy chatbot');

    const response = await apiFetch<{ knowledgeBase?: { id: string }; id?: string }>(
      '/api/v1/knowledge/bases',
      {
        method: 'POST',
        body: JSON.stringify({
          workspaceId,
          chatbotId: id,
          name: `Knowledge Base - ${name || 'Default'}`,
        }),
      }
    );
    const activeKbId = response.knowledgeBase?.id || response.id;
    if (!activeKbId) throw new Error('Không tạo được Knowledge Base');

    setKbId(activeKbId);
    return activeKbId;
  };

  const handleIngestDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    const wsId = getWorkspaceId();
    if (!id || !wsId || !docTitle.trim() || !docContent.trim()) return;

    setUploadingDoc(true);
    try {
      const activeKbId = await ensureKnowledgeBase(wsId);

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

  const handleIngestWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    const wsId = getWorkspaceId();
    if (!id || !wsId || !websiteUrl.trim()) return;

    setCrawlingWebsite(true);
    setWebsiteStatus('');
    try {
      const activeKbId = await ensureKnowledgeBase(wsId);
      await apiFetch('/api/v1/knowledge/documents/url', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: wsId,
          chatbotId: id,
          knowledgeBaseId: activeKbId,
          url: websiteUrl.trim(),
        }),
      });
      setWebsiteUrl('');
      setWebsiteStatus('Đã thêm nguồn. Tối đa 50 trang cùng domain đang được xử lý.');
      await loadKnowledge();
    } catch (err: any) {
      alert(err.message || 'Không thể nạp dữ liệu từ website');
    } finally {
      setCrawlingWebsite(false);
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

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const wsId = getWorkspaceId();
    if (!id || !wsId || !apiKeyName.trim()) return;

    setCreatingApiKey(true);
    setNewApiKeySecret('');
    setCopiedApiKey(false);
    try {
      const response = await apiFetch<{ apiKey: { secret: string } }>(
        `/api/v1/chatbots/${id}/api-keys`,
        {
          method: 'POST',
          body: JSON.stringify({ workspaceId: wsId, name: apiKeyName.trim() }),
        }
      );
      setNewApiKeySecret(response.apiKey.secret);
      setApiKeyName('');
      await loadApiKeys();
    } catch (err: any) {
      alert(err.message || 'Không thể tạo API key');
    } finally {
      setCreatingApiKey(false);
    }
  };

  const handleCopyApiKey = async () => {
    try {
      await navigator.clipboard.writeText(newApiKeySecret);
      setCopiedApiKey(true);
    } catch {
      alert('Không thể tự động sao chép. Hãy chọn và sao chép API key thủ công.');
    }
  };

  const handleRevokeApiKey = async (apiKeyId: string) => {
    if (!id || !confirm('Thu hồi API key này? Các ứng dụng đang dùng key sẽ mất quyền truy cập.')) {
      return;
    }
    const wsId = getWorkspaceId();
    if (!wsId) return;

    try {
      await apiFetch(
        `/api/v1/chatbots/${id}/api-keys/${apiKeyId}?workspaceId=${wsId}`,
        { method: 'DELETE' }
      );
      await loadApiKeys();
    } catch (err: any) {
      alert(err.message || 'Không thể thu hồi API key');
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

  const embedCode = `<script
  type="module"
  src="${window.location.origin}/widget.js"
  data-chatbot-id="${id || ''}"
  data-api-url="${API_URL}"
  async
></script>`;

  const handleCopyEmbed = () => {
    navigator.clipboard.writeText(embedCode);
    setCopiedEmbed(true);
    setTimeout(() => setCopiedEmbed(false), 2000);
  };

  const readyDocsCount = documents.filter(
    (d) =>
      d.status !== 'pending' &&
      d.status !== 'processing' &&
      d.status !== 'error' &&
      d.status !== 'failed'
  ).length;
  const SelectedLauncherIcon =
    launcherIconOptions.find((option) => option.id === widgetConfig.launcherIcon)?.Icon ??
    MessageCircle;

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
        <div className="botflow-detail-grid !items-start">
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

      {/* Main 2-column grid */}
      <div className="botflow-detail-grid !items-start">
        <div className="botflow-detail-content space-y-3 !self-start">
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
                aria-selected={activeTab === 'widget'}
                onClick={() => setActiveTab('widget')}
                className={`botflow-settings-tab ${
                  activeTab === 'widget'
                    ? 'bg-white text-blue-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare
                  className={`w-3.5 h-3.5 ${
                    activeTab === 'widget' ? 'text-blue-600' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span>Widget & Nhúng</span>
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

              {canManageApiKeys && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'api'}
                  onClick={() => setActiveTab('api')}
                  className={`botflow-settings-tab ${
                    activeTab === 'api'
                      ? 'bg-white text-blue-700 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <KeyRound
                    className={`w-3.5 h-3.5 ${
                      activeTab === 'api' ? 'text-blue-600' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>API Keys</span>
                </button>
              )}
            </div>
          </div>

          {/* TAB 1: KNOWLEDGE BASE / RAG */}
          {activeTab === 'knowledge' && (
            <div role="tabpanel" className="space-y-4">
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

              <section className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs">
                <div className="flex items-start gap-2 pb-3 border-b border-slate-100">
                  <div className="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Nạp từ URL hoặc Sitemap
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Crawler chỉ đọc HTML công khai cùng domain, tối đa 50 trang.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleIngestWebsite} className="mt-3 space-y-2.5">
                  <div>
                    <label
                      htmlFor="rag-website-url"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      URL trang web hoặc sitemap
                    </label>
                    <input
                      id="rag-website-url"
                      type="url"
                      required
                      maxLength={2048}
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://example.com/sitemap.xml"
                      className="w-full text-xs sm:text-sm rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none placeholder:text-slate-400 py-2 px-3 transition bg-white"
                    />
                  </div>
                  {websiteStatus && (
                    <p role="status" aria-live="polite" className="text-xs text-emerald-700">
                      {websiteStatus}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      Không tải file, script hoặc trang thuộc domain khác.
                    </span>
                    <button
                      type="submit"
                      disabled={crawlingWebsite}
                      className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-xs transition cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{crawlingWebsite ? 'Đang gửi...' : 'Nạp website'}</span>
                    </button>
                  </div>
                </form>
              </section>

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
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-medium text-slate-900 truncate">
                                {doc.name || doc.filename || doc.title || 'Tài liệu'}
                              </p>
                              {doc.sourceUrl && (
                                <p className="text-[10px] text-slate-500 truncate" title={doc.sourceUrl}>
                                  {doc.sourceUrl}
                                </p>
                              )}
                              {isError && doc.errorMessage && (
                                <p
                                  role="status"
                                  className="text-[10px] text-red-600 mt-0.5 line-clamp-2 break-words"
                                  title={doc.errorMessage}
                                >
                                  {doc.errorMessage}
                                </p>
                              )}
                            </div>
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
            <div role="tabpanel" className="space-y-4">
              <form
                onSubmit={handleSaveGeneral}
                className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Cấu hình tính cách & Mô hình AI
                    </h2>
                  </div>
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
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none transition bg-white"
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
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none transition bg-white"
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
                    rows={5}
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none transition leading-relaxed bg-white"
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

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-slate-400">
                    Temperature 0.2–0.3 giúp trả lời bám sát dữ liệu RAG
                  </span>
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
            </div>
          )}

          {/* TAB 3: WIDGET & EMBED */}
          {activeTab === 'widget' && (
            <div role="tabpanel" className="space-y-4">
              {/* Mã nhúng Website */}
              <section className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Mã nhúng Website (Embed Script)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Dán đoạn mã này vào trước thẻ đóng <code>&lt;/body&gt;</code> của trang web
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyEmbed}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer shrink-0"
                  >
                    {copiedEmbed ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        <span>Đã copy</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy mã</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="bg-slate-900 text-slate-100 rounded-lg p-3 text-xs font-mono overflow-x-auto leading-relaxed">
                  {embedCode}
                </pre>

                <div className="space-y-2 text-[11px] leading-relaxed text-slate-600">
                  <p className="font-bold text-slate-900">Chú thích:</p>
                  <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">type="module"</dt>
                      <dd>Tải widget dưới dạng JavaScript module.</dd>
                    </div>
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">src</dt>
                      <dd>Địa chỉ tệp widget.js mà trình duyệt sẽ tải.</dd>
                    </div>
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">
                        data-chatbot-id
                      </dt>
                      <dd>ID xác định chatbot sẽ được hiển thị trên website.</dd>
                    </div>
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">data-api-url</dt>
                      <dd>Địa chỉ API dùng để tải cấu hình và gửi tin nhắn.</dd>
                    </div>
                    <div>
                      <dt className="font-mono font-semibold text-slate-700">async</dt>
                      <dd>Tải widget bất đồng bộ, không chặn trang web hiển thị.</dd>
                    </div>
                  </dl>
                </div>
              </section>

              {/* Form Tùy chỉnh giao diện Widget */}
              <form
                onSubmit={handleSaveWidget}
                className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3.5"
              >
                <div className="pb-2.5 border-b border-slate-100 flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Tùy chỉnh giao diện Widget
                  </h2>
                </div>

                <fieldset>
                  <legend className="text-xs font-semibold text-slate-700 mb-2">
                    Biểu tượng nút chat
                  </legend>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {launcherIconOptions.map(({ id: iconId, label, Icon }) => {
                      const selected = widgetConfig.launcherIcon === iconId;
                      return (
                        <button
                          key={iconId}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            setWidgetConfig({ ...widgetConfig, launcherIcon: iconId })
                          }
                          className={`min-h-11 flex items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                            selected
                              ? 'border-blue-500 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="widget-theme-color"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Màu chủ đạo
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="widget-theme-color"
                        type="color"
                        value={widgetConfig.themeColor}
                        onChange={(e) =>
                          setWidgetConfig({ ...widgetConfig, themeColor: e.target.value })
                        }
                        className="h-9 w-11 rounded border border-slate-200 cursor-pointer bg-white"
                      />
                      <input
                        type="text"
                        value={widgetConfig.themeColor}
                        onChange={(e) =>
                          setWidgetConfig({ ...widgetConfig, themeColor: e.target.value })
                        }
                        className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs sm:text-sm font-mono uppercase text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="widget-position"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Vị trí bong bóng chat
                    </label>
                    <select
                      id="widget-position"
                      value={widgetConfig.position}
                      onChange={(e) =>
                        setWidgetConfig({
                          ...widgetConfig,
                          position: e.target.value as 'bottom-right' | 'bottom-left',
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs sm:text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                    >
                      <option value="bottom-right">Góc dưới bên phải</option>
                      <option value="bottom-left">Góc dưới bên trái</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="widget-bot-title"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Tiêu đề khung chat
                    </label>
                    <input
                      id="widget-bot-title"
                      type="text"
                      value={widgetConfig.botTitle}
                      onChange={(e) =>
                        setWidgetConfig({ ...widgetConfig, botTitle: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="widget-placeholder"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Placeholder ô nhập tin nhắn
                    </label>
                    <input
                      id="widget-placeholder"
                      type="text"
                      value={widgetConfig.placeholder}
                      onChange={(e) =>
                        setWidgetConfig({ ...widgetConfig, placeholder: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="widget-welcome-message"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Lời chào mở đầu
                  </label>
                  <textarea
                    id="widget-welcome-message"
                    rows={2}
                    value={widgetConfig.welcomeMessage}
                    onChange={(e) =>
                      setWidgetConfig({ ...widgetConfig, welcomeMessage: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={widgetConfig.showBranding}
                    onChange={(e) =>
                      setWidgetConfig({ ...widgetConfig, showBranding: e.target.checked })
                    }
                    className="rounded border-slate-300 accent-blue-600"
                  />
                  <span>Hiển thị dòng "Powered by BotFlow AI" ở chân widget</span>
                </label>

                {/* Live Mini Preview */}
                <div className="pt-2.5 border-t border-slate-100">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    Xem trước giao diện
                  </p>
                  <div className="max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
                          style={{ backgroundColor: widgetConfig.themeColor }}
                        >
                          <SelectedLauncherIcon className="h-5 w-5" aria-hidden="true" />
                          <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-slate-900">
                              {widgetConfig.botTitle || bot?.name || 'BotFlow AI'}
                            </span>
                            <span className="shrink-0 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Live
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400">Trợ lý AI</span>
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"
                      >
                        <X className="h-4 w-4" />
                      </span>
                    </div>

                    <div className="min-h-48 space-y-2.5 bg-slate-50 p-3">
                      <div className="flex items-start gap-2">
                        <div
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                          style={{ backgroundColor: widgetConfig.themeColor }}
                        >
                          <SelectedLauncherIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </div>
                        <div className="max-w-[85%] rounded-xl rounded-tl-sm border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800">
                          {widgetConfig.welcomeMessage}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pl-9">
                        {[
                          'Tóm tắt nội dung tài liệu?',
                          'Chính sách hỗ trợ?',
                          'Tính năng nổi bật?',
                        ].map((suggestion) => (
                          <span
                            key={suggestion}
                            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] text-slate-600"
                          >
                            {suggestion}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 border-t border-slate-200 bg-white p-2.5">
                      <div className="flex min-h-10 min-w-0 flex-1 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-400">
                        <span className="truncate">{widgetConfig.placeholder}</span>
                      </div>
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: widgetConfig.themeColor }}
                      >
                        <Send className="h-4 w-4" />
                      </span>
                    </div>

                    {widgetConfig.showBranding && (
                      <p className="bg-white pb-2 text-center text-[10px] text-slate-400">
                        Powered by BotFlow AI
                      </p>
                    )}
                  </div>
                  <div className="mt-2 flex max-w-sm justify-end">
                    <span
                      aria-hidden="true"
                      className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-sm"
                      style={{ backgroundColor: widgetConfig.themeColor }}
                    >
                      <SelectedLauncherIcon className="h-6 w-6" aria-hidden="true" />
                    </span>
                  </div>
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={savingWidget}
                    className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{savingWidget ? 'Đang lưu...' : 'Lưu giao diện Widget'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB: DOMAIN ALLOWLIST */}
          {activeTab === 'domains' && (
            <div role="tabpanel" className="space-y-4">
              <section className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Tên miền được phép nhúng Widget
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Production yêu cầu khai báo domain được phép nhúng widget
                      </p>
                    </div>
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
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none transition bg-white"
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
                    Chưa khai báo domain nào. Widget sẽ bị chặn trong production cho đến khi thêm domain.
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
              </section>
            </div>
          )}

          {activeTab === 'api' && canManageApiKeys && (
            <div role="tabpanel" className="space-y-4">
              <section className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-3">
                <div className="flex items-start gap-2 pb-3 border-b border-slate-100">
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">API cho ứng dụng của bạn</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Dùng REST API chung để kết nối ứng dụng mobile hoặc backend riêng. Chưa bao gồm
                      webhook Zalo OA/Facebook Messenger.
                    </p>
                  </div>
                </div>

                {apiAccessEnabled ? (
                  <form onSubmit={handleCreateApiKey} className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1">
                      <label
                        htmlFor="api-key-name"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Tên API key
                      </label>
                      <input
                        id="api-key-name"
                        type="text"
                        required
                        maxLength={100}
                        value={apiKeyName}
                        onChange={(e) => setApiKeyName(e.target.value)}
                        placeholder="Ví dụ: Ứng dụng iOS"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none transition bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={creatingApiKey || !apiKeyName.trim()}
                      className="inline-flex items-center justify-center gap-1.5 self-end min-h-9 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{creatingApiKey ? 'Đang tạo...' : 'Tạo API key'}</span>
                    </button>
                  </form>
                ) : (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    Tạo API key cần gói Edition hoặc Premium. Gói hiện tại:{' '}
                    <strong>{currentWorkspace?.plan || 'chưa xác định'}</strong>.
                  </div>
                )}

                {newApiKeySecret && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-2"
                  >
                    <p className="text-xs font-semibold text-emerald-900">
                      API key đã tạo. Sao chép ngay — secret sẽ không được hiển thị lại.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <label htmlFor="new-api-key-secret" className="sr-only">
                        API key mới
                      </label>
                      <input
                        id="new-api-key-secret"
                        type="text"
                        readOnly
                        value={newApiKeySecret}
                        className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-mono text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={handleCopyApiKey}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        {copiedApiKey ? 'Đã sao chép' : 'Sao chép'}
                      </button>
                    </div>
                  </div>
                )}
              </section>

              <section className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs">
                <h2 className="text-sm font-bold text-slate-900 mb-2">API keys đã cấp</h2>
                {apiKeys.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                    Chưa có API key.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {apiKeys.map((apiKey) => (
                      <div
                        key={apiKey.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {apiKey.name}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {apiKey.keyPrefix}••••••••
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Tạo {new Date(apiKey.createdAt).toLocaleDateString()}
                            {apiKey.lastUsedAt
                              ? ` · Dùng lần cuối ${new Date(apiKey.lastUsedAt).toLocaleDateString()}`
                              : ' · Chưa sử dụng'}
                          </p>
                        </div>
                        {apiKey.revokedAt ? (
                          <span className="text-[11px] font-semibold text-slate-500">Đã thu hồi</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRevokeApiKey(apiKey.id)}
                            className="inline-flex min-h-9 items-center justify-center gap-1.5 self-start sm:self-center rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Thu hồi
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-slate-900 rounded-xl p-4 text-slate-100">
                <h2 className="text-sm font-bold">Gọi REST chat</h2>
                <p className="text-[11px] text-slate-300 mt-1">
                  Giữ secret ở backend của bạn; không nhúng API key vào ứng dụng trình duyệt.
                </p>
                <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-3 text-[11px] leading-relaxed text-emerald-200">
{`curl -X POST https://YOUR_API_HOST/api/v1/client/chat \\
  -H "Authorization: Bearer bf_live_YOUR_SECRET" \\
  -H "Content-Type: application/json" \\
  -d '{"message":"Xin chào","visitorId":"visitor-123"}'`}
                </pre>
              </section>
            </div>
          )}
        </div>

        {/* CỘT PHẢI: LIVE TEST CHAT SANDBOX */}
        <div className="botflow-live-preview">
          <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-md shadow-slate-200/40 flex flex-col">
            <div className="bg-white px-4 py-2.5 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                    <SelectedLauncherIcon className="w-4 h-4" aria-hidden="true" />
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
                        <SelectedLauncherIcon className="w-3.5 h-3.5" aria-hidden="true" />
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