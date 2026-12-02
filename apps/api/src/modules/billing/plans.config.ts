export interface PlanDefinition {
  id: 'free' | 'basic' | 'standard' | 'edition' | 'premium';
  name: string;
  tagline: string;
  priceVnd: number;
  monthlyTokenLimit: number;
  monthlyMessageEstimate: number;
  maxChatbots: number;
  apiAccess: boolean;
  popular?: boolean;
  features: string[];
}

export const SUBSCRIPTION_PLANS: Record<PlanDefinition['id'], PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'Dùng thử & trải nghiệm cá nhân',
    priceVnd: 0,
    monthlyTokenLimit: 100_000,
    monthlyMessageEstimate: 200,
    maxChatbots: 1,
    apiAccess: false,
    features: [
      '100.000 tokens / tháng (~200 tin trả lời)',
      'Số trợ lý AI tối đa: 1',
      'Nhúng widget & huấn luyện tài liệu cơ bản',
    ],
  },
  basic: {
    id: 'basic',
    name: 'Basic',
    tagline: 'Startup, Chủ shop, Cá nhân',
    priceVnd: 550_000,
    monthlyTokenLimit: 2_500_000,
    monthlyMessageEstimate: 5_000,
    maxChatbots: 1,
    apiAccess: false,
    features: [
      '5.000 tin trả lời / tháng (2.5M tokens)',
      'Số trợ lý AI tối đa: 1',
      'Đầy đủ tính năng RAG & tùy chỉnh Widget',
    ],
  },
  standard: {
    id: 'standard',
    name: 'Standard',
    tagline: 'Doanh nghiệp nhỏ',
    priceVnd: 1_100_000,
    monthlyTokenLimit: 5_000_000,
    monthlyMessageEstimate: 10_000,
    maxChatbots: 2,
    apiAccess: false,
    popular: true,
    features: [
      '10.000 tin trả lời / tháng (5M tokens)',
      'Số trợ lý AI tối đa: 2',
      'Đầy đủ tính năng & phân quyền đội ngũ',
    ],
  },
  edition: {
    id: 'edition',
    name: 'Edition',
    tagline: 'Doanh nghiệp vừa',
    priceVnd: 2_750_000,
    monthlyTokenLimit: 12_500_000,
    monthlyMessageEstimate: 25_000,
    maxChatbots: 5,
    apiAccess: true,
    features: [
      '25.000 tin trả lời / tháng (12.5M tokens)',
      'Số trợ lý AI tối đa: 5',
      'Đầy đủ tính năng & ưu tiên xử lý RAG',
      'API key cho ứng dụng mobile và tích hợp riêng',
    ],
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    tagline: 'Doanh nghiệp lớn, Tập đoàn',
    priceVnd: 5_000_000,
    monthlyTokenLimit: 25_000_000,
    monthlyMessageEstimate: 50_000,
    maxChatbots: 10,
    apiAccess: true,
    features: [
      '50.000 tin trả lời / tháng (25M tokens)',
      'Số trợ lý AI tối đa: 10',
      'Đầy đủ tính năng & hỗ trợ kỹ thuật riêng',
      'API key cho ứng dụng mobile và tích hợp riêng',
    ],
  },
};

export function getPlanConfig(planId?: string | null): PlanDefinition {
  if (planId && planId in SUBSCRIPTION_PLANS) {
    return SUBSCRIPTION_PLANS[planId as PlanDefinition['id']];
  }
  return SUBSCRIPTION_PLANS.free;
}