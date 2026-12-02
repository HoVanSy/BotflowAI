import { useEffect, useState } from 'react';
import { CreditCard, Check, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface PlanItem {
  id: 'free' | 'basic' | 'standard' | 'edition' | 'premium';
  name: string;
  tagline: string;
  priceVnd: number;
  monthlyTokenLimit: number;
  monthlyMessageEstimate: number;
  maxChatbots: number;
  popular?: boolean;
  features: string[];
}

export function BillingPage() {
  const { currentWorkspace, refreshWorkspaces } = useAuth() as any;
  const wsId = currentWorkspace?.id || localStorage.getItem('botflow_workspace_id') || '';
  const currentPlan = (currentWorkspace?.plan || 'free').toLowerCase();

  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingPlan, setSubmittingPlan] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ plans: PlanItem[] }>('/api/v1/billing/plans')
      .then((res) => setPlans(res.plans || []))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const handleSelectPlan = async (plan: PlanItem) => {
    if (!wsId || plan.id === currentPlan) return;
    const confirmed = confirm(
      `Xác nhận chuyển Workspace "${currentWorkspace?.name}" sang gói ${plan.name} (${plan.priceVnd.toLocaleString('vi-VN')}đ/tháng)?`
    );
    if (!confirmed) return;

    setSubmittingPlan(plan.id);
    try {
      await apiFetch('/api/v1/billing/subscribe', {
        method: 'POST',
        body: JSON.stringify({ workspaceId: wsId, planId: plan.id }),
      });
      await refreshWorkspaces?.();
      alert(`Đã kích hoạt gói ${plan.name} thành công!`);
    } catch (err: any) {
      alert(err.message || 'Không thể nâng cấp gói dịch vụ');
    } finally {
      setSubmittingPlan(null);
    }
  };

  const paidPlans = plans.filter((p) => p.id !== 'free');

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <header className="botflow-page-header">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm"
            aria-hidden="true"
          >
            <CreditCard className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold tracking-tight text-slate-900">
              Gói dịch vụ & Nâng cấp
            </h1>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Chọn gói phù hợp với quy mô doanh nghiệp để mở rộng số lượng trợ lý AI và hạn mức tin nhắn
            </p>
          </div>
        </div>

        <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold uppercase text-indigo-700">
          Đang dùng: Gói {currentPlan}
        </span>
      </header>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Đang tải bảng giá gói dịch vụ...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch pt-2">
          {paidPlans.map((plan) => {
            const isCurrent = plan.id === currentPlan;
            const isStandard = plan.id === 'standard';
            return (
              <div
                key={plan.id}
                className={`bg-white rounded-xl flex flex-col overflow-hidden transition-all ${
                  isStandard
                    ? 'border-2 border-indigo-500 shadow-sm lg:-translate-y-1'
                    : 'border border-slate-200 shadow-sm hover:border-indigo-200'
                }`}
              >
                {/* Header gói */}
                <div
                  className={`px-4 py-4 text-center ${
                    isStandard
                      ? 'bg-white text-indigo-950'
                      : 'bg-indigo-50 text-indigo-950'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <h2 className="text-base font-bold">{plan.name}</h2>
                    {plan.popular && <Sparkles className="w-3.5 h-3.5 text-amber-300" />}
                  </div>
                  <p className="text-[11px] opacity-85 mt-0.5">{plan.tagline}</p>
                </div>

                {/* Giá tiền */}
                <div
                  className={`px-4 py-4 text-center ${
                    isStandard
                      ? 'bg-white border-b border-slate-100'
                      : 'bg-gradient-to-b from-indigo-50/70 to-white border-b border-indigo-100'
                  }`}
                >
                  <span className="text-[11px] font-medium text-slate-500 mr-1">VND</span>
                  <span className="text-xl font-extrabold text-slate-900">
                    {plan.priceVnd.toLocaleString('vi-VN')}
                  </span>
                  <span className="text-[11px] text-slate-500">/Tháng</span>
                </div>

                {/* Danh sách quyền lợi */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-5">
                  <ul className="space-y-2.5 text-xs text-slate-700">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    disabled={isCurrent || submittingPlan === plan.id}
                    onClick={() => handleSelectPlan(plan)}
                    className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      isCurrent
                        ? 'bg-slate-100 text-slate-500 cursor-default'
                        : plan.popular
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                        : 'border border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50'
                    }`}
                  >
                    {isCurrent
                      ? 'Gói hiện tại'
                      : submittingPlan === plan.id
                      ? 'Đang kích hoạt...'
                      : 'Đăng ký gói này'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}