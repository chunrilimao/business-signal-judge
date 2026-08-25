import assert from "node:assert/strict";
import test from "node:test";
import type { LLMArticleInput } from "../app/domain/llm";
import type { JSONCompletionRequest, StructuredJSONClient } from "../app/services/llm/deepseek-client";
import { runLLMWorkflow } from "../app/services/llm/llm-workflow";
import { runPureLLM } from "../app/services/llm/pure-llm";

const article: LLMArticleInput = {
  id: "CN26-001",
  company: "示例平台",
  title: "示例平台推出品牌激励计划",
  raw_text: "平台将向参与活动的品牌提供广告激励金和流量扶持。",
  source: "公开新闻",
};

class MockJSONClient implements StructuredJSONClient {
  readonly provider = "deepseek" as const;
  readonly model = "deepseek-v4-pro";
  readonly thinking = true as const;
  readonly reasoningEffort = "high" as const;
  readonly temperature = 0.1 as const;
  readonly requests: JSONCompletionRequest[] = [];

  constructor(private readonly outputs: unknown[]) {}

  async completeJSON(request: JSONCompletionRequest) {
    this.requests.push(request);
    return {
      data: this.outputs.shift(),
      model: this.model,
      apiCalls: 1,
      usage: { prompt_tokens: 20, completion_tokens: 8, total_tokens: 28 },
    };
  }
}

function payloadFrom(prompt: string): unknown {
  return JSON.parse(prompt.slice(prompt.indexOf("{") )) as unknown;
}

test("Pure LLM uses exactly one model call and returns accept", async () => {
  const client = new MockJSONClient([{ decision: "accept", reason: "新闻明确提供广告激励。", impact: "品牌投放成本下降，可能增加广告消耗。" }]);
  const result = await runPureLLM(article, client);
  assert.equal(client.requests.length, 1);
  assert.equal(result.decision, "accept");
  assert.equal(result.metadata.api_calls, 1);
  assert.equal(result.prompt_version, "v1");
  assert.equal(client.requests[0].maxTokens, 4096);
  assert.equal(typeof client.requests[0].validate, "function");
});

test("Pure LLM reject requires an empty impact", async () => {
  const client = new MockJSONClient([{ decision: "reject", reason: "新闻没有营销预算相关事实。", impact: "" }]);
  const result = await runPureLLM(article, client);
  assert.equal(result.decision, "reject");
  assert.equal(result.impact, "");
  assert.equal(client.requests.length, 1);
});

test("Pure LLM and Workflow receive the same public article fields and client configuration", async () => {
  const pureClient = new MockJSONClient([{ decision: "reject", reason: "事实不足。", impact: "" }]);
  const workflowClient = new MockJSONClient([{ decision: "reject", reason: "事实不足。" }]);
  await runPureLLM(article, pureClient);
  await runLLMWorkflow(article, { client: workflowClient });
  assert.deepEqual(payloadFrom(pureClient.requests[0].userPrompt), payloadFrom(workflowClient.requests[0].userPrompt));
  assert.deepEqual(
    { model: pureClient.model, thinking: pureClient.thinking, reasoning: pureClient.reasoningEffort },
    { model: workflowClient.model, thinking: workflowClient.thinking, reasoning: workflowClient.reasoningEffort },
  );
  for (const request of [pureClient.requests[0], workflowClient.requests[0]]) {
    assert.equal(request.maxTokens, 4096);
    assert.equal(typeof request.validate, "function");
    assert.doesNotMatch(request.userPrompt, /relevance_score|budget_directness|gold|Gold Label|人工标签|rule evidence/i);
  }
});

test("all five Workflow judges use the 4096 structured-output reliability strategy", async () => {
  const workflowClient = new MockJSONClient([
    { decision: "accept", reason: "新闻明确提供广告激励。" },
    {
      has_business_evidence: true,
      evidence_level: "B",
      evidence_type: ["commercial_product"],
      evidence_text: "平台向参与活动的品牌提供广告激励金和流量扶持",
      reason: "新闻明确披露已经实施的广告激励机制。",
    },
    {
      has_valid_mechanism: true,
      fact: "平台提供广告激励",
      business_change: "品牌投放成本下降",
      budget_effect: "品牌可能增加广告消耗",
      final_reason: "广告激励降低投放成本，可能增加广告消耗。",
    },
    { commercial_scope: "high", reason: "广告激励直接影响广告主投放。" },
    { decision: "accept", priority: "high", reason: "该变化值得进入核心日报。" },
  ]);
  await runLLMWorkflow(article, { client: workflowClient });
  assert.equal(workflowClient.requests.length, 5);
  for (const judgeRequest of workflowClient.requests) {
    assert.equal(judgeRequest.maxTokens, 4096);
    assert.equal(typeof judgeRequest.validate, "function");
  }
});

test("Pure LLM schema errors fail safely and never default to accept", async () => {
  const client = new MockJSONClient([{ decision: "accept", reason: "事实充足。", impact: "" }]);
  await assert.rejects(() => runPureLLM(article, client));
  assert.equal(client.requests.length, 1);
});
