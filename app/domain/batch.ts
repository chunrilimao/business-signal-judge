import type { CommercialScope, DailyPriority, LLMArticleInput, LLMDecision, WorkflowDecision } from "./llm";

export type BatchMode = "pure_llm" | "llm_workflow";

export type BatchArticleInput = Pick<LLMArticleInput, "id" | "company" | "title" | "raw_text" | "source">;

export interface BatchPrediction {
  id: string;
  decision: WorkflowDecision;
  reason: string;
  impact: string;
  mode: BatchMode;
  provider: "deepseek";
  model: string;
  prompt_version: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  finish_reason?: string | {
    relevance?: string;
    evidence?: string;
    impact?: string;
    scope?: string;
    daily_worthiness?: string;
  };
  relevance_decision?: LLMDecision;
  evidence_called?: boolean;
  evidence_valid?: boolean | null;
  impact_called?: boolean;
  impact_valid?: boolean | null;
  scope_called?: boolean;
  commercial_scope?: CommercialScope | null;
  daily_worthiness_called?: boolean;
  daily_priority?: DailyPriority | null;
}

export interface BatchFailure {
  id: string;
  error: {
    code: string;
    message: string;
    finish_reason?: string;
  };
}

export type BatchItemResult = BatchPrediction | BatchFailure;

export interface BatchSummary {
  total_articles: number;
  successful: number;
  failed: number;
  total_api_calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  empty_output_count: number;
  output_truncated_count: number;
  schema_error_count: number;
  network_error_count: number;
}

export interface BatchEvaluationResponse {
  mode: BatchMode;
  results: BatchItemResult[];
  summary: BatchSummary;
}
