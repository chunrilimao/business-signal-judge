import type { LLMArticleInput, LLMDecision, PureLLMResult, PureLLMScanResult } from "../../domain/llm";
import type { PureLLMScanResponse, ScanRequest } from "../../domain/scan";
import { getNewsProvider } from "../../providers/provider-factory";
import { normalizeArticle } from "../normalize-article";
import { runPureLLM } from "./pure-llm";

export type PureLLMRunner = (article: LLMArticleInput) => Promise<PureLLMResult>;

export async function runPureLLMMarketScan(
  request: ScanRequest,
  runner: PureLLMRunner = runPureLLM,
): Promise<PureLLMScanResponse> {
  const normalizedRequest: Required<ScanRequest> = {
    company: request.company.trim(),
    keywords: request.keywords?.trim() ?? "",
    days: Math.max(1, Math.min(30, Math.round(request.days || 3))),
    mode: "pure_llm",
  };
  const provider = getNewsProvider();
  const rawArticles = await provider.search(normalizedRequest);
  const results: PureLLMScanResult[] = [];

  for (const raw of rawArticles) {
    const candidate = normalizeArticle(raw, normalizedRequest.company);
    const judgment = await runner({
      id: candidate.id,
      company: candidate.company,
      title: candidate.title,
      raw_text: candidate.raw_text,
      source: candidate.source,
    });
    results.push({
      ...judgment,
      article: {
        id: candidate.id,
        company: candidate.company,
        title: candidate.title,
        url: candidate.url,
        source: candidate.source,
        published_at: candidate.published_at,
      },
    });
  }

  const counts: Record<LLMDecision, number> = { accept: 0, reject: 0 };
  results.forEach((result) => { counts[result.decision] += 1; });
  return {
    mode: "pure_llm",
    query: normalizedRequest,
    provider: provider.name,
    scanned_at: new Date().toISOString(),
    total_candidates: results.length,
    counts,
    results,
  };
}
