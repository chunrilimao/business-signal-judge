import assert from "node:assert/strict";
import test from "node:test";
import type { BatchEvaluationResponse, BatchPrediction } from "../app/domain/batch";
import { hasUnattributedRetries, parseBatchArticles, pathApiCalls } from "../app/components/batch-evaluation-utils";

test("batch UI parser accepts only the five public article fields", () => {
  const articles = parseBatchArticles(JSON.stringify([{
    id: "news-001",
    company: "某平台",
    title: "公开新闻标题",
    raw_text: "这是一段长度足够的公开新闻正文。",
    source: "公开媒体",
  }]));
  assert.deepEqual(articles[0], {
    id: "news-001",
    company: "某平台",
    title: "公开新闻标题",
    raw_text: "这是一段长度足够的公开新闻正文。",
    source: "公开媒体",
  });
  assert.throws(() => parseBatchArticles(JSON.stringify([{ ...articles[0], gold_label: "accept" }])), /不允许的字段/);
  assert.throws(() => parseBatchArticles(JSON.stringify([{ ...articles[0], relevance_score: 10 }])), /不允许的字段/);
});

function prediction(mode: "pure_llm" | "llm_workflow", stage?: "relevance" | "evidence" | "full"): BatchPrediction {
  return {
    id: "news-001",
    decision: "accept",
    reason: "存在商业信号。",
    impact: "可能影响预算。",
    mode,
    provider: "deepseek",
    model: "deepseek-v4-pro",
    prompt_version: "v1",
    prompt_tokens: 10,
    completion_tokens: 5,
    total_tokens: 15,
    ...(mode === "llm_workflow" ? {
      relevance_decision: "accept",
      evidence_called: stage === "evidence" || stage === "full",
      evidence_valid: stage === "full" ? true : null,
      impact_called: stage === "full",
      impact_valid: stage === "full" ? true : null,
      scope_called: stage === "full",
      commercial_scope: stage === "full" ? "high" : null,
      daily_worthiness_called: stage === "full",
      daily_priority: stage === "full" ? "high" : null,
    } : {}),
  };
}

test("batch UI reports one Pure LLM call and the Workflow path call count", () => {
  assert.equal(pathApiCalls(prediction("pure_llm")), 1);
  assert.equal(pathApiCalls(prediction("llm_workflow", "relevance")), 1);
  assert.equal(pathApiCalls(prediction("llm_workflow", "evidence")), 2);
  assert.equal(pathApiCalls(prediction("llm_workflow", "full")), 5);
});

test("batch UI detects retries that cannot be attributed to individual results", () => {
  const item = prediction("pure_llm");
  const response: BatchEvaluationResponse = {
    mode: "pure_llm",
    results: [item],
    summary: { total_articles: 1, successful: 1, failed: 0, total_api_calls: 2, prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, empty_output_count: 0, output_truncated_count: 0, schema_error_count: 0, network_error_count: 0 },
  };
  assert.equal(hasUnattributedRetries(response), true);
});
