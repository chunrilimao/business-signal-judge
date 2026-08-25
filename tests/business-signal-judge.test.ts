import assert from "node:assert/strict";
import test from "node:test";
import type { EvidenceJudgeResult, ImpactJudgeResult, LLMArticleInput, ScopeGateResult } from "../app/domain/llm";
import type { JSONCompletionRequest, StructuredJSONClient } from "../app/services/llm/deepseek-client";
import { DAILY_WORTHINESS_PROMPT_VERSION, DAILY_WORTHINESS_SYSTEM_PROMPT, runDailyWorthinessJudge } from "../app/services/llm/daily-worthiness";
import { runScopeGate } from "../app/services/llm/scope-gate";

const article: LLMArticleInput = {
  id: "signal-1",
  company: "示例平台",
  title: "平台上线广告投放工具",
  raw_text: "平台已向广告主上线自动素材生成和投放管理工具。",
  source: "公开媒体",
};

const evidence: EvidenceJudgeResult = {
  has_business_evidence: true,
  evidence_level: "B",
  evidence_type: ["commercial_product"],
  evidence_text: "已向广告主上线自动素材生成和投放管理工具",
  reason: "商业产品已经上线。",
};

const impact: ImpactJudgeResult = {
  has_valid_mechanism: true,
  fact: "广告投放工具已经上线",
  business_change: "广告主可以自动生成素材并管理投放",
  budget_effect: "平台广告服务能力发生变化",
  final_reason: "工具上线改变广告主的投放操作方式。",
};

class OneShotClient implements StructuredJSONClient {
  readonly provider = "deepseek" as const;
  readonly model = "deepseek-v4-pro-test";
  readonly thinking = true as const;
  readonly reasoningEffort = "high" as const;
  readonly temperature = 0.1 as const;
  readonly requests: JSONCompletionRequest[] = [];

  constructor(private readonly output: unknown) {}

  async completeJSON(request: JSONCompletionRequest) {
    this.requests.push(request);
    request.validate?.(this.output);
    return { data: this.output, apiCalls: 1, usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }, model: this.model };
  }
}

for (const commercialScope of ["high", "medium", "low"] as const) {
  test(`Scope Gate returns strict ${commercialScope} output`, async () => {
    const client = new OneShotClient({ commercial_scope: commercialScope, reason: "根据已有商业变化判断范围距离。" });
    const result = await runScopeGate(article, evidence, impact, client);
    assert.equal(result.judgment.commercial_scope, commercialScope);
    assert.equal(client.requests[0].maxTokens, 4096);
    assert.match(client.requests[0].userPrompt, /business_change|impact_result|evidence/);
    assert.doesNotMatch(client.requests[0].userPrompt, /gold_label|mentor|relevance_score/i);
  });
}

for (const [decision, priority] of [["accept", "high"], ["watch", "medium"], ["reject", "low"]] as const) {
  test(`Daily Worthiness preserves ${decision} with ${priority} priority`, async () => {
    const scope: ScopeGateResult = { commercial_scope: decision === "reject" ? "low" : "high", reason: "范围判断。" };
    const client = new OneShotClient({ decision, priority, reason: "根据有限日报篇幅作出优先级判断。" });
    const result = await runDailyWorthinessJudge(article, impact, scope, client);
    assert.equal(result.judgment.decision, decision);
    assert.equal(result.judgment.priority, priority);
    assert.equal(client.requests[0].maxTokens, 4096);
    assert.match(client.requests[0].userPrompt, /business_change|impact_result|scope/);
    assert.doesNotMatch(client.requests[0].userPrompt, /gold_label|mentor|relevance_score/i);
  });
}

test("Scope Gate schema error fails safely", async () => {
  const client = new OneShotClient({ commercial_scope: "critical", reason: "范围很高。" });
  await assert.rejects(() => runScopeGate(article, evidence, impact, client), /INVALID_SCOPE_GATE_SCHEMA/);
});

test("Daily Worthiness schema error fails safely", async () => {
  const client = new OneShotClient({ decision: "include", priority: "urgent", reason: "应进入。" });
  const scope: ScopeGateResult = { commercial_scope: "high", reason: "直接商业相关。" };
  await assert.rejects(() => runDailyWorthinessJudge(article, impact, scope, client), /INVALID_DAILY_WORTHINESS_SCHEMA/);
});

test("Daily v1.1 encodes the editorial gate and three distinct product outcomes", () => {
  assert.equal(DAILY_WORTHINESS_PROMPT_VERSION, "v1.1");
  assert.match(DAILY_WORTHINESS_SYSTEM_PROMPT, /Strategic Significance/);
  assert.match(DAILY_WORTHINESS_SYSTEM_PROMPT, /Scope of Impact/);
  assert.match(DAILY_WORTHINESS_SYSTEM_PROMPT, /Editorial Novelty/);
  assert.match(DAILY_WORTHINESS_SYSTEM_PROMPT, /Decision Usefulness/);
  assert.match(DAILY_WORTHINESS_SYSTEM_PROMPT, /Watch 既不是 Accept，也不是 Reject/);
  assert.match(DAILY_WORTHINESS_SYSTEM_PROMPT, /Evidence Level=A 不自动 Accept/);
  assert.match(DAILY_WORTHINESS_SYSTEM_PROMPT, /Scope=high 不自动 Accept/);
  assert.match(DAILY_WORTHINESS_SYSTEM_PROMPT, /局部 GMV/);
  assert.match(DAILY_WORTHINESS_SYSTEM_PROMPT, /核心平台收入或商业化表现发生足以改变市场判断/);
});
