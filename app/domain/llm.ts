export type LLMDecision = "accept" | "reject";
export type WorkflowDecision = LLMDecision | "watch";

export interface LLMArticleInput {
  id: string;
  company: string;
  title: string;
  raw_text: string;
  source?: string;
  published_at?: string;
}

export interface RelevanceJudgeResult {
  decision: LLMDecision;
  reason: string;
}

export type EvidenceLevel = "A" | "B" | "C" | "N";

export type BusinessEvidenceType =
  | "business_result"
  | "commercial_product"
  | "platform_change"
  | "ecosystem_change"
  | "business_rule"
  | "resource_allocation"
  | "observed_event";

export interface EvidenceJudgeResult {
  has_business_evidence: boolean;
  evidence_level: EvidenceLevel;
  evidence_type: BusinessEvidenceType[];
  evidence_text: string;
  reason: string;
}

export interface PureLLMJudgeResult {
  decision: LLMDecision;
  reason: string;
  impact: string;
}

export interface ImpactJudgeResult {
  has_valid_mechanism: boolean;
  fact: string;
  business_change: string;
  budget_effect: string;
  final_reason: string;
}

export type CommercialScope = "high" | "medium" | "low";

export interface ScopeGateResult {
  commercial_scope: CommercialScope;
  reason: string;
}

export type DailyPriority = "high" | "medium" | "low";

export interface DailyWorthinessResult {
  decision: WorkflowDecision;
  priority: DailyPriority;
  reason: string;
}

export interface TokenUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

export interface LLMExperimentMetadata extends TokenUsage {
  provider: "deepseek";
  model: string;
  thinking: true;
  reasoning_effort: "high";
  temperature: 0.1;
  api_calls: number;
  prompt_version: {
    relevance: string;
    evidence?: string;
    impact?: string;
    scope?: string;
    daily_worthiness?: string;
  };
  finish_reason?: {
    relevance?: string;
    evidence?: string;
    impact?: string;
    scope?: string;
    daily_worthiness?: string;
  };
}

export interface PureLLMResult {
  id: string;
  decision: LLMDecision;
  reason: string;
  impact: string;
  model: string;
  prompt_version: string;
  metadata: Omit<LLMExperimentMetadata, "prompt_version" | "finish_reason"> & {
    prompt_version: string;
    finish_reason?: string;
  };
}

export interface LLMWorkflowResult {
  id: string;
  decision: WorkflowDecision;
  reason: string;
  impact: string;
  workflow: {
    relevance_judge: RelevanceJudgeResult;
    evidence_judge?: EvidenceJudgeResult;
    impact_judge?: ImpactJudgeResult;
  };
  scope?: ScopeGateResult;
  daily_worthiness?: DailyWorthinessResult;
  model: string;
  prompt_version: {
    relevance: string;
    evidence?: string;
    impact?: string;
    scope?: string;
    daily_worthiness?: string;
  };
  metadata: LLMExperimentMetadata;
}

export interface LLMArticleReference {
  id: string;
  company: string;
  title: string;
  url: string;
  source: string;
  published_at: string;
}

export interface LLMScanResult extends LLMWorkflowResult {
  article: LLMArticleReference;
}

export interface PureLLMScanResult extends PureLLMResult {
  article: LLMArticleReference;
}
