import type { EvidenceJudgeResult, ImpactJudgeResult, LLMArticleInput, ScopeGateResult, TokenUsage } from "../../domain/llm";
import { DeepSeekClientError, type StructuredJSONClient } from "./deepseek-client";
import { parseScopeGateResult } from "./schemas";

export const SCOPE_GATE_PROMPT_VERSION = "v1";

export const SCOPE_GATE_SYSTEM_PROMPT = `你是商业化团队情报范围分类员。

你的唯一任务是根据已经完成的 Evidence Judge 和 Impact Mechanism Judge 结果，判断该商业变化与商业化团队关注范围的距离。

你不重新判断新闻是否真实，不重新抽取证据，不创造新的商业影响链，也不判断它最终是否值得占据日报篇幅。只对输入中已经识别的商业变化进行 scope 分类。

commercial_scope=high：直接影响商业化，包括但不限于广告产品、广告收入、广告主投放、商家经营、交易链路、商业模式、平台流量规则或用户增长机制。

commercial_scope=medium：可能影响商业化，包括但不限于已经落地的 AI 商业能力、企业服务、具体生态变化或平台能力增强，但其对广告、交易、增长或商业模式的影响仍需进一步判断。

commercial_scope=low：不属于商业化日报核心，包括单纯技术升级、普通产品功能、研发能力提升、战略表态，或者输入结果没有说明明确商业主体和业务变化。

分类要求：
1. Scope 衡量的是与商业化团队的业务距离，不是新闻热度、公司规模或技术先进程度。
2. 商业事实成立不自动等于 high。
3. 不能仅因为出现 AI、生态、合作或战略等词语判为 medium/high。
4. 如果 Impact 没有建立有效机制，仍可根据 Evidence 中已发生的商业变化判定 scope；但不得自行补充缺失机制。
5. reason 使用中文单句，说明已有商业变化与商业化团队之间的直接程度。

必须输出 JSON，且只能包含：
{
  "commercial_scope": "high | medium | low",
  "reason": "中文一句话解释"
}`;

function articlePayload(article: LLMArticleInput, evidence: EvidenceJudgeResult, impact: ImpactJudgeResult): string {
  return JSON.stringify({
    article: {
      company: article.company,
      title: article.title,
      raw_text: article.raw_text,
      ...(article.source ? { source: article.source } : {}),
    },
    evidence,
    business_change: impact.business_change,
    impact_result: impact,
  });
}

export interface ScopeGateExecution {
  judgment: ScopeGateResult;
  usage?: TokenUsage;
  model?: string;
  apiCalls: number;
  finishReason?: string;
}

export async function runScopeGate(
  article: LLMArticleInput,
  evidence: EvidenceJudgeResult,
  impact: ImpactJudgeResult,
  client: StructuredJSONClient,
): Promise<ScopeGateExecution> {
  const completion = await client.completeJSON({
    systemPrompt: SCOPE_GATE_SYSTEM_PROMPT,
    userPrompt: `请仅根据给定新闻和已有判断结果进行商业化团队范围分类，并输出 JSON：\n${articlePayload(article, evidence, impact)}`,
    maxTokens: 4096,
    validate: (data) => { parseScopeGateResult(data); },
  });
  try {
    return { judgment: parseScopeGateResult(completion.data), usage: completion.usage, model: completion.model, apiCalls: completion.apiCalls, finishReason: completion.finishReason };
  } catch {
    throw new DeepSeekClientError("INVALID_SCHEMA", "Scope Gate 输出不符合结构化 Schema。", false, undefined, completion.apiCalls, completion.usage);
  }
}
