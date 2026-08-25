import assert from "node:assert/strict";
import test from "node:test";
import type { BatchArticleInput } from "../app/domain/batch";
import type { LLMExperimentMetadata, LLMWorkflowResult, PureLLMResult } from "../app/domain/llm";
import { runBatchEvaluation } from "../app/services/llm/batch-evaluation";
import { DeepSeekClientError } from "../app/services/llm/deepseek-client";

const articles: BatchArticleInput[] = ["001", "002", "003"].map((id) => ({
  id: `CN26-${id}`,
  company: "示例平台",
  title: `公开新闻 ${id}`,
  raw_text: "这是一段用于批量实验的公开新闻事实文本。",
  source: "公开来源",
}));

function workflowMetadata(apiCalls: number, multiplier = 1): LLMExperimentMetadata {
  return {
    provider: "deepseek",
    model: "deepseek-v4-pro",
    thinking: true,
    reasoning_effort: "high",
    temperature: 0.1,
    api_calls: apiCalls,
    prompt_version: { relevance: "v1", ...(apiCalls > 1 ? { impact: "v1" } : {}) },
    prompt_tokens: 10 * multiplier,
    completion_tokens: 5 * multiplier,
    total_tokens: 15 * multiplier,
  };
}

function pureResult(article: BatchArticleInput): PureLLMResult {
  const baseMetadata = workflowMetadata(1);
  return {
    id: article.id,
    decision: "reject",
    reason: "事实不足。",
    impact: "",
    model: "deepseek-v4-pro",
    prompt_version: "v1",
    metadata: {
      provider: baseMetadata.provider,
      model: baseMetadata.model,
      thinking: baseMetadata.thinking,
      reasoning_effort: baseMetadata.reasoning_effort,
      temperature: baseMetadata.temperature,
      api_calls: baseMetadata.api_calls,
      prompt_version: "v1",
      prompt_tokens: baseMetadata.prompt_tokens,
      completion_tokens: baseMetadata.completion_tokens,
      total_tokens: baseMetadata.total_tokens,
    },
  };
}

function workflowResult(article: BatchArticleInput, impactCalled: boolean): LLMWorkflowResult {
  const relevance = { decision: "accept" as const, reason: "存在预算事实。" };
  const evidence = impactCalled ? { has_business_evidence: true, evidence_level: "B" as const, evidence_type: ["commercial_product" as const], evidence_text: "广告激励已上线", reason: "存在商业变化。" } : undefined;
  const impact = impactCalled ? { has_valid_mechanism: true, fact: "广告激励", business_change: "成本下降", budget_effect: "可能增加投放", final_reason: "可能增加投放。" } : undefined;
  const scope = impactCalled ? { commercial_scope: "high" as const, reason: "直接影响广告投放。" } : undefined;
  const dailyWorthiness = impactCalled ? { decision: "watch" as const, priority: "medium" as const, reason: "值得持续观察。" } : undefined;
  return {
    id: article.id,
    decision: impactCalled ? "watch" : "reject",
    reason: impactCalled ? dailyWorthiness!.reason : "事实不足。",
    impact: impactCalled ? "可能增加投放。" : "",
    workflow: { relevance_judge: impactCalled ? relevance : { decision: "reject", reason: "事实不足。" }, ...(evidence ? { evidence_judge: evidence } : {}), ...(impact ? { impact_judge: impact } : {}) },
    ...(scope ? { scope } : {}),
    ...(dailyWorthiness ? { daily_worthiness: dailyWorthiness } : {}),
    model: "deepseek-v4-pro",
    prompt_version: { relevance: "v1", ...(impactCalled ? { evidence: "v1", impact: "v1", scope: "v1", daily_worthiness: "v1" } : {}) },
    metadata: workflowMetadata(impactCalled ? 5 : 1, impactCalled ? 5 : 1),
  };
}

test("one failed article does not stop a Pure LLM batch and usage includes actual calls", async () => {
  const response = await runBatchEvaluation("pure_llm", articles, {
    pureLLMRunner: async (article) => {
      if (article.id === "CN26-002") {
        throw new DeepSeekClientError("RATE_LIMITED", "请求过快。", true, 429, 2, { prompt_tokens: 4, completion_tokens: 1, total_tokens: 5 });
      }
      return pureResult(article);
    },
  });
  assert.equal(response.results.length, 3);
  assert.deepEqual(response.summary, {
    total_articles: 3,
    successful: 2,
    failed: 1,
    total_api_calls: 4,
    prompt_tokens: 24,
    completion_tokens: 11,
    total_tokens: 35,
    empty_output_count: 0,
    output_truncated_count: 0,
    schema_error_count: 0,
    network_error_count: 1,
  });
  assert.equal(response.results[1].id, "CN26-002");
  assert.ok("error" in response.results[1]);
});

test("Workflow batch preserves Scope, Daily Watch, and five-stage call totals", async () => {
  const response = await runBatchEvaluation("llm_workflow", articles.slice(0, 2), {
    workflowRunner: async (article) => workflowResult(article, article.id === "CN26-002"),
  });
  assert.equal(response.summary.total_api_calls, 6);
  assert.equal(response.summary.prompt_tokens, 60);
  assert.equal(response.summary.completion_tokens, 30);
  assert.equal(response.summary.total_tokens, 90);
  const first = response.results[0];
  const second = response.results[1];
  assert.ok(!("error" in first) && first.impact_called === false && first.impact_valid === null);
  assert.ok(!("error" in second) && second.decision === "watch" && second.impact_called === true && second.impact_valid === true);
  assert.ok(!("error" in second) && second.commercial_scope === "high" && second.daily_priority === "medium");
});

test("batch rejects label or rule fields per item without running the model", async () => {
  let calls = 0;
  const contaminated = [{ ...articles[0], gold_label: "accept", relevance_score: 10 }];
  const response = await runBatchEvaluation("pure_llm", contaminated, {
    pureLLMRunner: async (article) => { calls += 1; return pureResult(article); },
  });
  assert.equal(calls, 0);
  assert.equal(response.summary.failed, 1);
  assert.equal(response.summary.total_api_calls, 0);
  assert.ok("error" in response.results[0]);
});

test("batch summary groups final structured-output errors for diagnostics", async () => {
  const response = await runBatchEvaluation("pure_llm", articles, {
    pureLLMRunner: async (article) => {
      if (article.id === "CN26-001") throw new DeepSeekClientError("EMPTY_OUTPUT", "空输出。", true, undefined, 3);
      if (article.id === "CN26-002") throw new DeepSeekClientError("OUTPUT_TRUNCATED", "输出截断。", true, undefined, 3, undefined, "length");
      throw new DeepSeekClientError("INVALID_SCHEMA", "Schema 错误。", true, undefined, 3);
    },
  });
  assert.equal(response.summary.successful, 0);
  assert.equal(response.summary.failed, 3);
  assert.equal(response.summary.total_api_calls, 9);
  assert.equal(response.summary.empty_output_count, 1);
  assert.equal(response.summary.output_truncated_count, 1);
  assert.equal(response.summary.schema_error_count, 1);
  assert.equal(response.summary.network_error_count, 0);
  assert.ok("error" in response.results[1] && response.results[1].error.finish_reason === "length");
});
