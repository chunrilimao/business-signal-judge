import assert from "node:assert/strict";
import test from "node:test";
import type { LLMArticleInput, LLMWorkflowResult } from "../app/domain/llm";
import type { JSONCompletionRequest, StructuredJSONClient } from "../app/services/llm/deepseek-client";
import { runManualArticle } from "../app/services/llm/manual-article-service";
import { runPureLLM } from "../app/services/llm/pure-llm";

const article: LLMArticleInput = {
  id: "manual-test",
  company: "示例平台",
  title: "平台推出广告激励计划",
  raw_text: "平台宣布向参与活动的品牌提供广告激励金。",
  source: "公开新闻",
};

class ManualMockClient implements StructuredJSONClient {
  readonly provider = "deepseek" as const;
  readonly model = "deepseek-v4-pro";
  readonly thinking = true as const;
  readonly reasoningEffort = "high" as const;
  readonly temperature = 0.1 as const;
  readonly requests: JSONCompletionRequest[] = [];

  async completeJSON(request: JSONCompletionRequest) {
    this.requests.push(request);
    return {
      data: { decision: "accept", reason: "新闻明确提供广告激励。", impact: "品牌投放成本下降，可能增加广告消耗。" },
      model: this.model,
      apiCalls: 1,
      usage: { prompt_tokens: 12, completion_tokens: 6, total_tokens: 18 },
    };
  }
}

test("manual Pure LLM uses the exact user article, one client call, and no Workflow runner", async () => {
  const client = new ManualMockClient();
  let workflowCalls = 0;
  const result = await runManualArticle("pure_llm", article, {
    pureLLMRunner: (input) => runPureLLM(input, client),
    workflowRunner: async () => { workflowCalls += 1; throw new Error("Workflow must not run"); },
  });
  assert.equal(client.requests.length, 1);
  assert.equal(workflowCalls, 0);
  assert.equal(result.metadata.api_calls, 1);
  const userPrompt = client.requests[0].userPrompt;
  const payload = JSON.parse(userPrompt.slice(userPrompt.indexOf("{"))) as Record<string, unknown>;
  assert.deepEqual(payload, {
    company: article.company,
    title: article.title,
    raw_text: article.raw_text,
    source: article.source,
  });
  assert.deepEqual(Object.keys(payload).sort(), ["company", "raw_text", "source", "title"]);
});

test("manual Workflow keeps its existing runner path and does not call Pure LLM", async () => {
  let pureCalls = 0;
  let workflowCalls = 0;
  const workflowResult: LLMWorkflowResult = {
    id: article.id,
    decision: "reject",
    reason: "当前事实不足。",
    impact: "",
    workflow: { relevance_judge: { decision: "reject", reason: "当前事实不足。" } },
    model: "deepseek-v4-pro",
    prompt_version: { relevance: "v1" },
    metadata: {
      provider: "deepseek",
      model: "deepseek-v4-pro",
      thinking: true,
      reasoning_effort: "high",
      temperature: 0.1,
      api_calls: 1,
      prompt_version: { relevance: "v1" },
      prompt_tokens: 10,
      completion_tokens: 4,
      total_tokens: 14,
    },
  };
  const result = await runManualArticle("llm_workflow", article, {
    pureLLMRunner: async () => { pureCalls += 1; throw new Error("Pure LLM must not run"); },
    workflowRunner: async (input) => { workflowCalls += 1; assert.deepEqual(input, article); return workflowResult; },
  });
  assert.equal(pureCalls, 0);
  assert.equal(workflowCalls, 1);
  assert.deepEqual(result, workflowResult);
});
