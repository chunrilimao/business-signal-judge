import type { LLMArticleInput, PureLLMResult } from "../../domain/llm";
import { createDeepSeekClient, DeepSeekClientError, type StructuredJSONClient } from "./deepseek-client";
import { parsePureLLMJudgeResult } from "./schemas";

export const PURE_LLM_PROMPT_VERSION = "v1";

export const PURE_LLM_SYSTEM_PROMPT = `你是一名负责互联网平台行业的战略/商业化分析人员。

请仅根据提供的新闻标题、事实摘要和来源信息，判断该新闻是否值得进入一份面向一线商业团队的「广告/营销预算影响日报」。

判断目标不是判断新闻是否重要，而是判断它是否已经提供足够事实，表明可能影响目标公司的广告、营销、品牌、获客、促销或其他商业化预算决策。

接受：当前新闻已经提供足够信息，值得进入日报。典型情况包括：
- 广告、营销、品牌或获客预算变化
- 广告产品或投放工具变化
- 流量政策变化
- 大促补贴、招商或商家激励
- 新业务或市场扩张，并存在较清晰的营销预算传导
- 监管变化直接影响广告、促销、补贴或营销活动

不接受：新闻本身可能很重要，但当前事实不足以证明值得进入广告/营销预算影响日报。例如：
- 单纯技术发布
- 普通产品功能更新
- 总营收或用户增长，但没有营销关联
- 一般组织调整
- 泛战略表态
- 需要很长、很弱的推测链才能联系到广告预算

如果只是未来“可能产生影响”，但当前新闻没有足够事实，则不接受。

仅允许使用新闻本身的事实。不要搜索互联网。不要使用外部知识补充新闻事实。

必须输出 JSON，且只能包含：
{"decision":"accept 或 reject","reason":"简洁的中文理由","impact":"一句中文预算或商业行动影响"}

decision=reject 时 impact 必须为空字符串。decision=accept 时 impact 用一句中文说明可能的广告/营销预算或商业行动影响。reason 尽量简洁。`;

function articlePayload(article: LLMArticleInput): string {
  return JSON.stringify({
    company: article.company,
    title: article.title,
    raw_text: article.raw_text,
    ...(article.source ? { source: article.source } : {}),
  });
}

export async function runPureLLM(
  article: LLMArticleInput,
  client: StructuredJSONClient = createDeepSeekClient(),
): Promise<PureLLMResult> {
  const completion = await client.completeJSON({
    systemPrompt: PURE_LLM_SYSTEM_PROMPT,
    userPrompt: `请判断以下公开新闻，并输出 JSON：\n${articlePayload(article)}`,
    maxTokens: 4096,
    validate: (data) => { parsePureLLMJudgeResult(data); },
  });

  let judgment;
  try {
    judgment = parsePureLLMJudgeResult(completion.data);
  } catch {
    throw new DeepSeekClientError("INVALID_SCHEMA", "Pure LLM 输出不符合结构化 Schema。", false, undefined, completion.apiCalls, completion.usage);
  }
  const model = completion.model ?? client.model;
  return {
    id: article.id,
    ...judgment,
    model,
    prompt_version: PURE_LLM_PROMPT_VERSION,
    metadata: {
      provider: client.provider,
      model,
      thinking: client.thinking,
      reasoning_effort: client.reasoningEffort,
      temperature: client.temperature,
      api_calls: completion.apiCalls,
      prompt_version: PURE_LLM_PROMPT_VERSION,
      ...(completion.finishReason ? { finish_reason: completion.finishReason } : {}),
      ...completion.usage,
    },
  };
}
