import type { BatchArticleInput, BatchEvaluationResponse, BatchItemResult, BatchPrediction } from "../domain/batch";

const ARTICLE_KEYS = ["id", "company", "title", "raw_text", "source"] as const;
const MAX_BATCH_SIZE = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(record: Record<string, unknown>, key: "id" | "company" | "title" | "raw_text", index: number): string {
  const value = record[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`第 ${index + 1} 条新闻的 ${key} 必须是非空字符串。`);
  }
  return value.trim();
}

export function parseBatchArticles(input: string): BatchArticleInput[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new Error("请输入有效的 JSON 数组。");
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("输入必须是非空 JSON 数组。");
  }
  if (parsed.length > MAX_BATCH_SIZE) {
    throw new Error(`一次最多提交 ${MAX_BATCH_SIZE} 条新闻。`);
  }

  return parsed.map((value, index) => {
    if (!isRecord(value)) throw new Error(`第 ${index + 1} 条新闻必须是 JSON 对象。`);
    const extraKeys = Object.keys(value).filter((key) => !ARTICLE_KEYS.includes(key as typeof ARTICLE_KEYS[number]));
    if (extraKeys.length > 0) {
      throw new Error(`第 ${index + 1} 条新闻包含不允许的字段：${extraKeys.join(", ")}。`);
    }
    const source = value.source;
    if (source !== undefined && typeof source !== "string") {
      throw new Error(`第 ${index + 1} 条新闻的 source 必须是字符串。`);
    }
    return {
      id: requiredText(value, "id", index),
      company: requiredText(value, "company", index),
      title: requiredText(value, "title", index),
      raw_text: requiredText(value, "raw_text", index),
      ...(typeof source === "string" && source.trim() ? { source: source.trim() } : {}),
    };
  });
}

export function isBatchPrediction(item: BatchItemResult): item is BatchPrediction {
  return !("error" in item);
}

export function pathApiCalls(item: BatchPrediction): number {
  if (item.mode === "pure_llm") return 1;
  return 1
    + Number(item.evidence_called ?? false)
    + Number(item.impact_called ?? false)
    + Number(item.scope_called ?? false)
    + Number(item.daily_worthiness_called ?? false);
}

export function hasUnattributedRetries(response: BatchEvaluationResponse): boolean {
  const minimumCalls = response.results
    .filter(isBatchPrediction)
    .reduce((sum, item) => sum + pathApiCalls(item), 0);
  return response.summary.total_api_calls > minimumCalls;
}
