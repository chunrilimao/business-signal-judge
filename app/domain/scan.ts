import type { Article, RelevanceDecision } from "./article";
import type { LLMDecision, LLMScanResult, PureLLMScanResult, WorkflowDecision } from "./llm";

export type ScanMode = "rule" | "pure_llm" | "llm_workflow";

export interface ScanRequest {
  company: string;
  keywords?: string;
  days: number;
  mode?: ScanMode;
}

export interface ScanResponse {
  mode: "rule";
  query: Required<ScanRequest>;
  provider: string;
  scanned_at: string;
  total_candidates: number;
  counts: Record<RelevanceDecision, number>;
  articles: Article[];
}

export interface LLMScanResponse {
  mode: "llm_workflow";
  query: Required<ScanRequest>;
  provider: string;
  scanned_at: string;
  total_candidates: number;
  counts: Record<WorkflowDecision, number>;
  results: LLMScanResult[];
}

export interface PureLLMScanResponse {
  mode: "pure_llm";
  query: Required<ScanRequest>;
  provider: string;
  scanned_at: string;
  total_candidates: number;
  counts: Record<LLMDecision, number>;
  results: PureLLMScanResult[];
}

export type MarketScanResponse = ScanResponse | PureLLMScanResponse | LLMScanResponse;
