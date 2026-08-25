export const RELEVANCE_CONFIG = {
  scoreRange: { min: 0, max: 10 },
  thresholds: {
    include: 6,
    review: 4,
  },
  constraints: {
    requireBudgetPathWhenDirectnessIsZero: true,
  },
} as const;

export const DIMENSION_LABELS = {
  zh: {
    budget_directness: "预算直接性",
    business_scale: "业务规模",
    resource_signal: "资源信号",
    business_outcome: "经营结果",
    novelty: "新颖性",
  },
  en: {
    budget_directness: "budget directness",
    business_scale: "business scale",
    resource_signal: "resource signal",
    business_outcome: "business outcome",
    novelty: "novelty",
  },
} as const;
