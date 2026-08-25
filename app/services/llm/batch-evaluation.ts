import type {
  BatchArticleInput,
  BatchEvaluationResponse,
  BatchFailure,
  BatchItemResult,
  BatchMode,
  BatchPrediction,
} from "../../domain/batch";
import type { LLMWorkflowResult, PureLLMResult, TokenUsage } from "../../domain/llm";
import { DeepSeekClientError } from "./deepseek-client";
import { DAILY_WORTHINESS_PROMPT_VERSION } from "./daily-worthiness";
import { EVIDENCE_PROMPT_VERSION } from "./evidence-judge";
import { IMPACT_PROMPT_VERSION } from "./impact-judge";
import { runLLMWorkflow } from "./llm-workflow";
import { runPureLLM } from "./pure-llm";
import { RELEVANCE_PROMPT_VERSION } from "./relevance-judge";
import { SCOPE_GATE_PROMPT_VERSION } from "./scope-gate";

const ALLOWED_ARTICLE_KEYS = ["id", "company", "title", "raw_text", "source"] as const;
const DEFAULT_CONCURRENCY = 2;

export interface BatchEvaluationDependencies {
  pureLLMRunner?: (article: BatchArticleInput) => Promise<PureLLMResult>;
  workflowRunner?: (article: BatchArticleInput) => Promise<LLMWorkflowResult>;
  concurrency?: number;
}

interface ItemFailureDetails {
  result: BatchFailure;
  apiCalls: number;
  usage?: TokenUsage;
}

function inputId(value: unknown, index: number): string {
  if (typeof value === "object" && value !== null && "id" in value && typeof value.id === "string" && value.id.trim()) {
    return value.id.trim();
  }
  return `invalid-${index + 1}`;
}

function validateArticle(value: unknown): BatchArticleInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Article must be an object.");
  const record = value as Record<string, unknown>;
  const extraKeys = Object.keys(record).filter((key) => !ALLOWED_ARTICLE_KEYS.includes(key as typeof ALLOWED_ARTICLE_KEYS[number]));
  if (extraKeys.length > 0) throw new Error(`Unsupported article fields: ${extraKeys.join(", ")}.`);
  if (typeof record.id !== "string" || !record.id.trim()) throw new Error("id is required.");
  if (typeof record.company !== "string" || record.company.trim().length < 2) throw new Error("company must contain at least 2 characters.");
  if (typeof record.title !== "string" || record.title.trim().length < 2) throw new Error("title must contain at least 2 characters.");
  if (typeof record.raw_text !== "string" || record.raw_text.trim().length < 10) throw new Error("raw_text must contain at least 10 characters.");
  if (record.raw_text.length > 30_000) throw new Error("raw_text cannot exceed 30,000 characters.");
  if (record.source !== undefined && typeof record.source !== "string") throw new Error("source must be a string when provided.");
  return {
    id: record.id.trim(),
    company: record.company.trim(),
    title: record.title.trim(),
    raw_text: record.raw_text.trim(),
    ...(typeof record.source === "string" && record.source.trim() ? { source: record.source.trim() } : {}),
  };
}

function failure(id: string, error: unknown): ItemFailureDetails {
  if (error instanceof DeepSeekClientError) {
    return {
      result: { id, error: { code: error.code, message: error.message, ...(error.finishReason ? { finish_reason: error.finishReason } : {}) } },
      apiCalls: error.apiCalls,
      usage: error.usage,
    };
  }
  return {
    result: { id, error: { code: "ITEM_FAILED", message: error instanceof Error ? error.message : "Article evaluation failed." } },
    apiCalls: 0,
  };
}

function usageValue(value: number | undefined): number {
  return value ?? 0;
}

function purePrediction(result: PureLLMResult): BatchPrediction {
  return {
    id: result.id,
    decision: result.decision,
    reason: result.reason,
    impact: result.impact,
    mode: "pure_llm",
    provider: result.metadata.provider,
    model: result.metadata.model,
    prompt_version: result.prompt_version,
    prompt_tokens: usageValue(result.metadata.prompt_tokens),
    completion_tokens: usageValue(result.metadata.completion_tokens),
    total_tokens: usageValue(result.metadata.total_tokens),
    ...(result.metadata.finish_reason ? { finish_reason: result.metadata.finish_reason } : {}),
  };
}

function workflowPromptVersion(): string {
  return `${RELEVANCE_PROMPT_VERSION}+${EVIDENCE_PROMPT_VERSION}+${IMPACT_PROMPT_VERSION}+${SCOPE_GATE_PROMPT_VERSION}+${DAILY_WORTHINESS_PROMPT_VERSION}`;
}

function workflowPrediction(result: LLMWorkflowResult): BatchPrediction {
  const impact = result.workflow.impact_judge;
  const evidence = result.workflow.evidence_judge;
  return {
    id: result.id,
    decision: result.decision,
    reason: result.reason,
    impact: result.impact,
    mode: "llm_workflow",
    provider: result.metadata.provider,
    model: result.metadata.model,
    prompt_version: workflowPromptVersion(),
    prompt_tokens: usageValue(result.metadata.prompt_tokens),
    completion_tokens: usageValue(result.metadata.completion_tokens),
    total_tokens: usageValue(result.metadata.total_tokens),
    ...(result.metadata.finish_reason ? { finish_reason: result.metadata.finish_reason } : {}),
    relevance_decision: result.workflow.relevance_judge.decision,
    evidence_called: evidence !== undefined,
    evidence_valid: evidence?.has_business_evidence ?? null,
    impact_called: impact !== undefined,
    impact_valid: impact?.has_valid_mechanism ?? null,
    scope_called: result.scope !== undefined,
    commercial_scope: result.scope?.commercial_scope ?? null,
    daily_worthiness_called: result.daily_worthiness !== undefined,
    daily_priority: result.daily_worthiness?.priority ?? null,
  };
}

async function mapWithConcurrency<T, R>(items: readonly T[], concurrency: number, handler: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await handler(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

export async function runBatchEvaluation(
  mode: BatchMode,
  rawArticles: readonly unknown[],
  dependencies: BatchEvaluationDependencies = {},
): Promise<BatchEvaluationResponse> {
  const pureLLMRunner = dependencies.pureLLMRunner ?? runPureLLM;
  const workflowRunner = dependencies.workflowRunner ?? runLLMWorkflow;
  const requestedConcurrency = dependencies.concurrency ?? DEFAULT_CONCURRENCY;
  const concurrency = Number.isFinite(requestedConcurrency)
    ? Math.max(1, Math.min(4, Math.floor(requestedConcurrency)))
    : DEFAULT_CONCURRENCY;
  let totalApiCalls = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;

  const results = await mapWithConcurrency(rawArticles, concurrency, async (raw, index): Promise<BatchItemResult> => {
    const id = inputId(raw, index);
    try {
      const article = validateArticle(raw);
      let prediction: BatchPrediction;
      let apiCalls: number;
      if (mode === "pure_llm") {
        const result = await pureLLMRunner(article);
        prediction = purePrediction(result);
        apiCalls = result.metadata.api_calls;
      } else {
        const result = await workflowRunner(article);
        prediction = workflowPrediction(result);
        apiCalls = result.metadata.api_calls;
      }
      totalApiCalls += apiCalls;
      promptTokens += prediction.prompt_tokens;
      completionTokens += prediction.completion_tokens;
      totalTokens += prediction.total_tokens;
      return prediction;
    } catch (error) {
      const details = failure(id, error);
      totalApiCalls += details.apiCalls;
      promptTokens += usageValue(details.usage?.prompt_tokens);
      completionTokens += usageValue(details.usage?.completion_tokens);
      totalTokens += usageValue(details.usage?.total_tokens);
      return details.result;
    }
  });

  const successful = results.filter((result) => !("error" in result)).length;
  const errorCount = (...codes: string[]) => results.filter((result) => "error" in result && codes.includes(result.error.code)).length;
  return {
    mode,
    results,
    summary: {
      total_articles: results.length,
      successful,
      failed: results.length - successful,
      total_api_calls: totalApiCalls,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: totalTokens,
      empty_output_count: errorCount("EMPTY_OUTPUT"),
      output_truncated_count: errorCount("OUTPUT_TRUNCATED"),
      schema_error_count: errorCount("INVALID_SCHEMA"),
      network_error_count: errorCount("NETWORK_ERROR", "TIMEOUT", "UPSTREAM_UNAVAILABLE", "RATE_LIMITED"),
    },
  };
}
