import { useEffect, useState } from 'react';
import { BarChart3, MessageSquare, MessagesSquare, Zap, AlertTriangle, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface AnalyticsResponse {
  quota: {
    plan: string;
    monthlyTokensUsed: number;
    monthlyTokenLimit: number;
    usagePercent: number;
  };
  summary: {
    days: number;
    monthlyRequests: number;
    totalConversations: number;
    totalMessages: number;
  };
  dailyUsage: Array<{
    date: string;
    tokens: number;
    requests: number;
  }>;
  byChatbot: Array<{
    chatbotId: string;
    chatbotName: string;
    modelName: string;
    status: string;
    tokensUsed: number;
    requestCount: number;
  }>;
  memberActivity: Array<{
    userId: string;
    fullName: string;
    email: string;
    handledConversations: number;
    closedConversations: number;
    replyCount: number;
    firstHandledAt: string | null;
    lastHandledAt: string | null;
  }>;
  chatHistory: Array<{
    conversationId: string;
    visitorId: string;
    chatbotName: string;
    status: 'waiting_human' | 'human' | 'closed';
    assignedName: string | null;
    handoffRequestedAt: string | null;
    startedAt: string;
    endedAt: string | null;
  }>;
}

export function AnalyticsPage() {
  const { currentWorkspace } = useAuth() as any;
  const wsId = currentWorkspace?.id || localStorage.getItem('botflow_workspace_id') || '';

  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!wsId) return;
    let cancelled = false;
    setLoading(true);
    apiFetch<AnalyticsResponse>(`/api/v1/analytics?workspaceId=${wsId}&days=${days}`)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [wsId, days]);

  const maxDailyTokens = Math.max(1, ...(data?.dailyUsage.map((d) => d.tokens) || [1]));
  const isNearQuota = (data?.quota.usagePercent ?? 0) >= 85;

  return (
    <div className="botflow-page botflow-list-page">
      <header className="botflow-page-header">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm"
            aria-hidden="true"
          >
            <BarChart3 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold tracking-tight text-slate-900">
              Thống kê & hạn mức Token
            </h1>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Theo dõi lưu lượng hội thoại, tin nhắn và mức tiêu thụ AI theo tháng
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          {([7, 14, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                days === d
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {d} ngày
            </button>
          ))}
        </div>
      </header>

      {loading && !data ? (
        <div className="mt-4 bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Đang tải dữ liệu thống kê...
        </div>
      ) : data ? (
        <>
          {/* Thanh hạn mức Token tháng */}
          <div className="mt-4 bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <span className="text-sm font-bold text-slate-900">
                  Hạn mức Token tháng này
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                  Gói {data.quota.plan}
                </span>
              </div>
              <span className="text-xs font-semibold text-slate-700">
                {data.quota.monthlyTokensUsed.toLocaleString('vi-VN')} /{' '}
                {data.quota.monthlyTokenLimit.toLocaleString('vi-VN')} tokens (
                {data.quota.usagePercent}%)
              </span>
            </div>

            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  data.quota.usagePercent >= 100
                    ? 'bg-red-600'
                    : isNearQuota
                    ? 'bg-amber-500'
                    : 'bg-blue-600'
                }`}
                style={{ width: `${Math.min(100, data.quota.usagePercent)}%` }}
              />
            </div>

            {isNearQuota && (
              <p className="flex items-center gap-1.5 text-xs text-amber-700">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {data.quota.usagePercent >= 100
                    ? 'Workspace đã chạm giới hạn Token tháng. Widget tạm ngưng phản hồi cho tới chu kỳ tiếp theo hoặc khi nâng gói.'
                    : 'Lượng token đã dùng vượt 85% hạn mức tháng.'}
                </span>
              </p>
            )}
          </div>

          {/* 3 Thẻ KPI */}
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Phiên hội thoại ({days} ngày)</span>
                <MessagesSquare className="w-4 h-4 text-blue-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {data.summary.totalConversations.toLocaleString('vi-VN')}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Tổng tin nhắn ({days} ngày)</span>
                <MessageSquare className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {data.summary.totalMessages.toLocaleString('vi-VN')}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>Lượt phản hồi AI (tháng này)</span>
                <Zap className="w-4 h-4 text-amber-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {data.summary.monthlyRequests.toLocaleString('vi-VN')}
              </p>
            </div>
          </div>

          {/* Biểu đồ cột Token theo ngày */}
          <div className="mt-3 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              Token tiêu thụ theo ngày ({days} ngày gần nhất)
            </h2>
            <div className="h-44 flex items-end gap-1.5 pt-4 border-b border-slate-100">
              {data.dailyUsage.map((item) => {
                const heightPct = Math.max(4, Math.round((item.tokens / maxDailyTokens) * 100));
                return (
                  <div
                    key={item.date}
                    className="flex-1 flex flex-col items-center justify-end h-full group relative"
                  >
                    <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute -top-7 bg-slate-900 text-white text-[10px] px-2 py-0.5 rounded whitespace-nowrap z-10">
                      {item.date.slice(5)}: {item.tokens.toLocaleString('vi-VN')} tokens
                    </div>
                    <div
                      className="w-full max-w-[28px] bg-blue-500/85 hover:bg-blue-600 rounded-t transition-all"
                      style={{ height: `${item.tokens === 0 ? 3 : heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>{data.dailyUsage[0]?.date}</span>
              <span>{data.dailyUsage[data.dailyUsage.length - 1]?.date}</span>
            </div>
          </div>

          {/* Bảng tiêu thụ theo từng Chatbot */}
          <div className="mt-3 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              Mức tiêu thụ theo từng Chatbot (Tháng này)
            </h2>
            {data.byChatbot.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">Chưa có chatbot nào trong Workspace.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="py-2 font-semibold">Chatbot</th>
                      <th className="py-2 font-semibold">Model</th>
                      <th className="py-2 font-semibold text-right">Lượt gọi AI</th>
                      <th className="py-2 font-semibold text-right">Tokens đã dùng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.byChatbot.map((bot) => (
                      <tr key={bot.chatbotId}>
                        <td className="py-2.5 font-semibold text-slate-900">{bot.chatbotName}</td>
                        <td className="py-2.5 text-slate-600 font-mono text-[11px]">
                          {bot.modelName}
                        </td>
                        <td className="py-2.5 text-right text-slate-700">
                          {bot.requestCount.toLocaleString('vi-VN')}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-slate-900">
                          {bot.tokensUsed.toLocaleString('vi-VN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Hoạt động hỗ trợ của các thành viên */}
          <div className="mt-3 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Users className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Hoạt động chat của thành viên ({days} ngày)
            </h2>
            {!data.memberActivity?.length ? (
              <p className="py-3 text-xs text-slate-500">
                Chưa có thành viên nào nhận hoặc trả lời hội thoại hỗ trợ.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="py-2 font-semibold">Thành viên</th>
                      <th className="py-2 text-right font-semibold">Hội thoại đã nhận</th>
                      <th className="py-2 text-right font-semibold">Tin nhắn nhân viên</th>
                      <th className="py-2 text-right font-semibold">Đã đóng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.memberActivity.map((member) => (
                      <tr key={member.userId}>
                        <td className="py-2.5">
                          <p className="font-semibold text-slate-900">{member.fullName}</p>
                          <p className="text-[11px] text-slate-500">{member.email}</p>
                        </td>
                        <td className="py-2.5 text-right text-slate-700">
                          {member.handledConversations.toLocaleString('vi-VN')}
                        </td>
                        <td className="py-2.5 text-right text-slate-700">
                          {member.replyCount.toLocaleString('vi-VN')}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-slate-900">
                          {member.closedConversations.toLocaleString('vi-VN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-3 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              Lịch sử chuyển hỗ trợ trực tiếp
            </h2>
            {!data.chatHistory?.length ? (
              <p className="py-3 text-xs text-slate-500">
                Chưa có hội thoại chuyển sang nhân viên trong khoảng thời gian này.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="py-2 font-semibold">Chatbot</th>
                      <th className="py-2 font-semibold">Khách hàng</th>
                      <th className="py-2 font-semibold">Nhân viên</th>
                      <th className="py-2 font-semibold">Trạng thái</th>
                      <th className="py-2 font-semibold">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.chatHistory.map((history) => (
                      <tr key={history.conversationId}>
                        <td className="py-2.5 font-semibold text-slate-900">
                          {history.chatbotName}
                        </td>
                        <td className="py-2.5 text-slate-600">
                          {history.visitorId.slice(0, 10)}...
                        </td>
                        <td className="py-2.5 text-slate-600">
                          {history.assignedName || 'Chưa phân công'}
                        </td>
                        <td className="py-2.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            history.status === 'closed'
                              ? 'bg-slate-100 text-slate-600'
                              : history.status === 'waiting_human'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-blue-50 text-blue-700'
                          }`}>
                            {history.status === 'waiting_human'
                              ? 'Đang chờ'
                              : history.status === 'human'
                                ? 'Đang hỗ trợ'
                                : 'Đã đóng'}
                          </span>
                        </td>
                        <td className="py-2.5 text-slate-600">
                          {new Date(
                            history.handoffRequestedAt || history.startedAt
                          ).toLocaleString('vi-VN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </>
      ) : null}
    </div>
  );
}