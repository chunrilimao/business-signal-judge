import type { LLMArticleInput, RelevanceJudgeResult, TokenUsage } from "../../domain/llm";
import { DeepSeekClientError, type StructuredJSONClient } from "./deepseek-client";
import { parseRelevanceJudgeResult } from "./schemas";

export const RELEVANCE_PROMPT_VERSION = "v2.1";

export const RELEVANCE_SYSTEM_PROMPT = `你是商业化情报日报的范围筛选员。你只判断一条公开新闻是否属于商业情报范围、是否值得进入后续商业影响分析。

目标是提前发现能够反映企业商业状态、经营表现、商业化能力、用户与流量变化、增长策略、外部经营环境或营销机会的重要信号，而不是只识别企业主动发起的商业动作，也不是收集所有公司新闻。

核心判断：
1. 新闻是否反映企业经营表现、商业化能力、用户流量、产品战略或外部环境发生了有意义的变化？
2. 该变化是否与企业商业状态、平台经营、增长、市场竞争或商业化相关？
3. 是否值得交给 Impact Judge 进一步判断商业影响？

倾向接受以下信息：
- 明确的营销商业动作，例如广告投放、营销预算、品牌活动、商家增长计划、用户获取计划、流量扶持或商业合作。
- 潜在商业化机会，例如重要的新产品或 AI 产品发布、新业务上线、新市场进入、用户增长策略、会员体系升级、商业化能力建设、广告产品升级或投放工具升级。
- 企业增长和竞争动作，例如平台扩张、补贴策略、生态建设或商业模式变化。
- 商业经营信号，例如广告收入、营销收入、GMV、交易规模、核心业务、市场份额或业务规模的增长与下降。
- 用户和流量信号，例如用户规模、DAU、MAU、用户活跃、使用时长、用户增长或流量结构变化。
- 政策和外部环境信号，例如促销监管、补贴政策、平台经营规则、监管要求或行业规则变化。

经营表现变化能够反映企业商业状态、平台经营能力或市场趋势，因此不要求新闻同时包含新的主动商业动作。政策和监管变化只要可能改变企业运营方式、营销策略、补贴活动、商业投入或竞争条件，也属于商业情报范围。

Relevance 阶段不需要判断最终商业影响机制是否已经成立，也不需要建立完整预算传导链。只要新闻存在以下任意一种有事实支持的变化，即使尚未证明广告预算变化，也应倾向 Accept 并进入 Impact Judge：
1. 企业经营表现变化；
2. 商业化能力变化；
3. 用户或流量变化；
4. 产品、业务或战略变化；
5. 政策、监管或行业环境变化。

新业务、新产品和新市场通常可能带来用户教育、获客、品牌建设或市场推广需求。判断路径可以是：
新闻事实 → 企业经营状态、能力、用户流量、产品战略或外部环境变化 → 具有商业情报价值、值得进一步分析。

倾向拒绝以下信息：
- 纯技术性能升级，且没有明确商业应用场景。
- 孤立的会计数字或普通财务信息，且不能反映商业化表现、用户增长、平台经营、核心业务或市场竞争变化。
- 人事变化，且没有明确影响业务方向。
- 与增长、用户、市场拓展或商业化无关的信息。
- 纯观点、评论或预测，且没有可核验的新闻事实。
- 只能依赖很长、很弱或脱离新闻事实的推测链才能建立商业机会。

只使用新闻提供的事实，不搜索互联网，不引入外部事实。允许做有新闻事实支撑的合理范围判断，但不得虚构企业计划。Relevance 只负责判断是否属于商业情报范围，不要提前承担 Impact Judge 的最终机制验证职责。reason 使用中文、单句、尽量不超过 50 字，并说明新闻事实与商业情报价值之间的关键联系。

必须输出 JSON，且只能包含以下结构之一：
{"decision":"accept","reason":"一句中文事实理由"}
{"decision":"reject","reason":"一句中文事实理由"}`;

function articlePayload(article: LLMArticleInput): string {
  return JSON.stringify({
    company: article.company,
    title: article.title,
    raw_text: article.raw_text,
    ...(article.source ? { source: article.source } : {}),
  });
}

export interface RelevanceJudgeExecution {
  judgment: RelevanceJudgeResult;
  usage?: TokenUsage;
  model?: string;
  apiCalls: number;
  finishReason?: string;
}

export async function runRelevanceJudge(article: LLMArticleInput, client: StructuredJSONClient): Promise<RelevanceJudgeExecution> {
  const completion = await client.completeJSON({
    systemPrompt: RELEVANCE_SYSTEM_PROMPT,
    userPrompt: `请判断以下公开新闻，并输出 JSON：\n${articlePayload(article)}`,
    maxTokens: 4096,
    validate: (data) => { parseRelevanceJudgeResult(data); },
  });
  try {
    return { judgment: parseRelevanceJudgeResult(completion.data), usage: completion.usage, model: completion.model, apiCalls: completion.apiCalls, finishReason: completion.finishReason };
  } catch {
    throw new DeepSeekClientError("INVALID_SCHEMA", "Relevance Judge 输出不符合结构化 Schema。", false, undefined, completion.apiCalls, completion.usage);
  }
}
