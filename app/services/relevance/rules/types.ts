export const RELEVANCE_DIMENSIONS = [
  "budget_directness",
  "business_scale",
  "resource_signal",
  "business_outcome",
  "novelty",
] as const;

export type RelevanceDimension = (typeof RELEVANCE_DIMENSIONS)[number];

export interface SignalRule {
  score: 1 | 2;
  phrases?: readonly string[];
  patterns?: readonly RegExp[];
}

export type DimensionRules = Record<RelevanceDimension, readonly SignalRule[]>;

export interface LanguageSignalRules {
  dimensions: DimensionRules;
  budgetPathPhrases: readonly string[];
  budgetPathPatterns?: readonly RegExp[];
}
