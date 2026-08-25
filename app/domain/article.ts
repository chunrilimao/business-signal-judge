export const relevanceDecisions = ["include", "review", "reject"] as const;
export type RelevanceDecision = (typeof relevanceDecisions)[number];
export type Score = 0 | 1 | 2;

export interface RelevanceAssessment {
  budget_directness: Score;
  business_scale: Score;
  resource_signal: Score;
  business_outcome: Score;
  novelty: Score;
  relevance_score: number;
  relevance_decision: RelevanceDecision;
  relevance_reason: string;
}

export type ImpactDirection = "positive" | "negative" | "neutral" | "unclear";
export type Confidence = "high" | "medium" | "low";

export interface BusinessImpact {
  direction: ImpactDirection;
  reason: string;
  confidence: Confidence;
}

export interface Article {
  id: string;
  company: string;
  title: string;
  url: string;
  source: string;
  published_at: string;
  raw_text: string;
  summary: string;
  relevance: RelevanceAssessment;
  business_impact: BusinessImpact;
}

export interface CandidateArticle {
  id: string;
  company: string;
  title: string;
  url: string;
  source: string;
  published_at: string;
  raw_text: string;
}
