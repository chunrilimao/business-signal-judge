import assert from "node:assert/strict";
import test from "node:test";
import type { LLMArticleInput } from "../app/domain/llm";
import { DeepSeekClientError, type JSONCompletionRequest, type StructuredJSONClient } from "../app/services/llm/deepseek-client";
import { runLLMWorkflow } from "../app/services/llm/llm-workflow";

const article: LLMArticleInput = {
  id: "article-1",
  company: "示例平台",
  title: "示例平台推出广告激励计划",
  raw_text: "平台将向品牌提供广告激励金和流量扶持。",
  source: "公开新闻",
};

const validEvidence = {
  has_business_evidence: true,
  evidence_level: "B",
  evidence_type: ["commercial_product"],
  evidence_text: "平台向品牌提供广告激励金和流量扶持",
  reason: "新闻明确披露已经实施的广告激励机制。",
};

const highScope = {
  commercial_scope: "high",
  reason: "广告激励直接作用于广告主投放和平台商业化。",
};

const acceptDaily = {
  decision: "accept",
  priority: "high",
  reason: "广告激励直接改变品牌投放成本，值得进入核心日报。",
};

class QueueJSONClient implements StructuredJSONClient {
  readonly provider = "deepseek" as const;
  readonly model = "deepseek-v4-pro-test";
  readonly thinking = true as const;
  readonly reasoningEffort = "high" as const;
  readonly temperature = 0.1 as const;
  readonly requests: JSONCompletionRequest[] = [];

  constructor(private readonly outputs: unknown[]) {}

  async completeJSON(request: JSONCompletionRequest) {
    this.requests.push(request);
    if (this.outputs.length === 0) throw new Error("No mock output configured");
    return {
      data: this.outputs.shift(),
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      apiCalls: 1,
    };
  }
}

test("relevance reject skips the impact judge", async () => {
  const client = new QueueJSONClient([{ decision: "reject", reason: "新闻仅为普通技术升级，未提供营销预算事实。" }]);
  const result = await runLLMWorkflow(article, { client });
  assert.equal(result.decision, "reject");
  assert.equal(result.impact, "");
  assert.equal(result.workflow.impact_judge, undefined);
  assert.equal(client.requests.length, 1);
  assert.deepEqual(result.metadata, {
    provider: "deepseek",
    model: "deepseek-v4-pro-test",
    thinking: true,
    reasoning_effort: "high",
    temperature: 0.1,
    api_calls: 1,
    prompt_version: { relevance: "v2.1" },
    prompt_tokens: 10,
    completion_tokens: 5,
    total_tokens: 15,
  });
});

test("valid relevance and impact mechanism produce final accept", async () => {
  const client = new QueueJSONClient([
    { decision: "accept", reason: "平台明确提供广告激励金和流量扶持。" },
    validEvidence,
    {
      has_valid_mechanism: true,
      fact: "平台向品牌提供广告激励金和流量扶持",
      business_change: "品牌站内投放的边际成本下降",
      budget_effect: "品牌增加试投或广告消耗的可能性提高",
      final_reason: "广告激励降低投放成本，可能推动品牌增加站内广告预算。",
    },
    highScope,
    acceptDaily,
  ]);
  const result = await runLLMWorkflow(article, { client });
  assert.equal(result.decision, "accept");
  assert.match(result.impact, /增加站内广告预算/);
  assert.equal(client.requests.length, 5);
  assert.deepEqual(result.prompt_version, { relevance: "v2.1", evidence: "v1.2", impact: "v3.3", scope: "v1", daily_worthiness: "v1.1" });
  assert.equal(result.metadata.total_tokens, 75);
});

test("evidence veto rejects and skips the impact judge", async () => {
  const client = new QueueJSONClient([
    { decision: "accept", reason: "AI 产品发布属于商业情报范围。" },
    {
      has_business_evidence: false,
      evidence_level: "N",
      evidence_type: [],
      evidence_text: "",
      reason: "产品发布没有用户采用、交易或商业机制变化事实。",
    },
  ]);
  const result = await runLLMWorkflow(article, { client });
  assert.equal(result.decision, "reject");
  assert.equal(result.workflow.evidence_judge?.has_business_evidence, false);
  assert.equal(result.workflow.impact_judge, undefined);
  assert.equal(client.requests.length, 2);
  assert.equal(result.metadata.api_calls, 2);
});

test("observed Level C evidence continues through Impact, Scope and Daily", async () => {
  const client = new QueueJSONClient([
    { decision: "accept", reason: "已发布产品属于商业情报范围。" },
    {
      has_business_evidence: true,
      evidence_level: "C",
      evidence_type: ["observed_event"],
      evidence_text: "公司已经发布新一代AI模型",
      reason: "发布事件已经发生，但直接商业证据较弱。",
    },
    {
      has_valid_mechanism: false,
      fact: "公司已经发布新一代AI模型",
      business_change: "",
      budget_effect: "",
      final_reason: "当前事实不足以建立明确商业影响机制。",
    },
    { commercial_scope: "low", reason: "通用技术发布与商业化团队距离较远。" },
    { decision: "reject", priority: "low", reason: "发布事件已发生，但缺少业务机制和日报决策价值。" },
  ]);
  const result = await runLLMWorkflow(article, { client });
  assert.equal(result.workflow.evidence_judge?.evidence_level, "C");
  assert.equal(result.workflow.impact_judge?.has_valid_mechanism, false);
  assert.equal(result.decision, "reject");
  assert.equal(client.requests.length, 5);
});

test("invalid impact mechanism still reaches Scope and Daily, which can reject it", async () => {
  const client = new QueueJSONClient([
    { decision: "accept", reason: "新闻提到新的商业合作。" },
    validEvidence,
    {
      has_valid_mechanism: false,
      fact: "新闻仅提到商业合作",
      business_change: "",
      budget_effect: "",
      final_reason: "当前事实不足以建立明确的广告/营销预算传导。",
    },
    { commercial_scope: "medium", reason: "商业合作可能相关，但机制尚不明确。" },
    { decision: "reject", priority: "low", reason: "合作缺少明确影响机制，不值得进入日报。" },
  ]);
  const result = await runLLMWorkflow(article, { client });
  assert.equal(result.decision, "reject");
  assert.equal(result.reason, "合作缺少明确影响机制，不值得进入日报。");
  assert.equal(result.impact, "");
  assert.equal(client.requests.length, 5);
});

test("Daily Worthiness can preserve an uncertain signal as watch", async () => {
  const client = new QueueJSONClient([
    { decision: "accept", reason: "新闻属于商业情报范围。" },
    validEvidence,
    {
      has_valid_mechanism: false,
      fact: "平台已经上线新的商家服务入口",
      business_change: "",
      budget_effect: "",
      final_reason: "当前事实不足以建立明确商业影响机制。",
    },
    { commercial_scope: "medium", reason: "新入口可能影响商家经营，但影响仍不明确。" },
    { decision: "watch", priority: "medium", reason: "入口已经落地但商业影响仍需观察。" },
  ]);
  const result = await runLLMWorkflow(article, { client });
  assert.equal(result.decision, "watch");
  assert.equal(result.daily_worthiness?.priority, "medium");
  assert.equal(result.metadata.api_calls, 5);
});

test("low Scope still reaches Daily Worthiness", async () => {
  const client = new QueueJSONClient([
    { decision: "accept", reason: "新闻属于商业情报范围。" },
    validEvidence,
    {
      has_valid_mechanism: true,
      fact: "平台更新单点功能",
      business_change: "用户可使用一个新设置项",
      budget_effect: "商业影响有限",
      final_reason: "只形成单点产品能力变化。",
    },
    { commercial_scope: "low", reason: "普通功能更新距离商业化团队较远。" },
    { decision: "reject", priority: "low", reason: "单点功能变化不值得占据日报篇幅。" },
  ]);
  const result = await runLLMWorkflow(article, { client });
  assert.equal(result.scope?.commercial_scope, "low");
  assert.equal(result.decision, "reject");
  assert.equal(client.requests.length, 5);
});

test("invalid judge schema fails safely and never defaults to accept", async () => {
  const client = new QueueJSONClient([{ decision: "accept" }]);
  await assert.rejects(
    () => runLLMWorkflow(article, { client }),
    (error: unknown) => error instanceof Error && error.message.includes("Schema"),
  );
});

test("invalid impact veto fields fail safely", async () => {
  const client = new QueueJSONClient([
    { decision: "accept", reason: "新闻明确提供广告激励。" },
    validEvidence,
    {
      has_valid_mechanism: false,
      fact: "平台宣布广告激励",
      business_change: "投放成本下降",
      budget_effect: "广告消耗可能增加",
      final_reason: "当前事实不足。",
    },
  ]);

  await assert.rejects(
    () => runLLMWorkflow(article, { client }),
    (error: unknown) => error instanceof DeepSeekClientError && error.code === "INVALID_SCHEMA",
  );
});

test("judge prompts send only public article fields and no rule baseline output", async () => {
  const client = new QueueJSONClient([{ decision: "reject", reason: "当前新闻没有预算相关事实。" }]);
  await runLLMWorkflow(article, { client });
  const userPrompt = client.requests[0].userPrompt;
  assert.match(userPrompt, /company/);
  assert.match(userPrompt, /raw_text/);
  assert.doesNotMatch(userPrompt, /relevance_score|budget_directness|gold|人工标签/);
});

test("impact judge input is independent from the stage 1 reason", async () => {
  const stageOneReason = "STAGE_ONE_PRIVATE_REASON_SHOULD_NOT_REACH_IMPACT";
  const client = new QueueJSONClient([
    { decision: "accept", reason: stageOneReason },
    validEvidence,
    {
      has_valid_mechanism: true,
      fact: "平台提供广告激励金",
      business_change: "品牌投放成本下降",
      budget_effect: "品牌可能增加广告消耗",
      final_reason: "广告激励降低投放成本，可能增加广告消耗。",
    },
    highScope,
    acceptDaily,
  ]);
  await runLLMWorkflow(article, { client });
  assert.equal(client.requests.length, 5);
  assert.doesNotMatch(client.requests[1].userPrompt, new RegExp(stageOneReason));
  assert.doesNotMatch(client.requests[2].userPrompt, new RegExp(stageOneReason));
  assert.doesNotMatch(client.requests[2].systemPrompt, /Stage 1|第一阶段已|已经接受|值得接受/);
  assert.match(client.requests[2].userPrompt, /company|title|raw_text|source/);
  assert.doesNotMatch(client.requests[2].userPrompt, /relevance_score|budget_directness|gold|人工标签/);
});

test("impact judge input does not contain the Evidence Judge output", async () => {
  const privateEvidenceReason = "PRIVATE_EVIDENCE_REASON_SHOULD_NOT_REACH_IMPACT";
  const client = new QueueJSONClient([
    { decision: "accept", reason: "新闻属于商业情报范围。" },
    { ...validEvidence, reason: privateEvidenceReason },
    {
      has_valid_mechanism: true,
      fact: "平台提供广告激励金",
      business_change: "品牌投放成本下降",
      budget_effect: "品牌可能增加广告消耗",
      final_reason: "广告激励降低投放成本，可能增加广告消耗。",
    },
    highScope,
    acceptDaily,
  ]);
  await runLLMWorkflow(article, { client });
  assert.doesNotMatch(client.requests[2].userPrompt, new RegExp(privateEvidenceReason));
  assert.doesNotMatch(client.requests[2].userPrompt, /has_business_evidence|evidence_level|evidence_type/);
});
