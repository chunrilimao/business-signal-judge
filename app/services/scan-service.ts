import type { Article, RelevanceDecision } from "../domain/article";
import type { ScanRequest, ScanResponse } from "../domain/scan";
import { getNewsProvider } from "../providers/provider-factory";
import { analyzeBusinessImpact } from "./business-impact";
import { normalizeArticle } from "./normalize-article";
import { assessRelevance } from "./relevance/relevance-filter";

export async function runMarketScan(request: ScanRequest): Promise<ScanResponse> {
  const normalizedRequest: Required<ScanRequest> = {
    company: request.company.trim(),
    keywords: request.keywords?.trim() ?? "",
    days: Math.max(1, Math.min(30, Math.round(request.days || 3))),
    mode: "rule",
  };
  const provider = getNewsProvider();
  const rawArticles = await provider.search(normalizedRequest);
  const articles: Article[] = rawArticles.map((raw) => {
    const candidate = normalizeArticle(raw, normalizedRequest.company);
    const { assessment, summary } = assessRelevance(candidate);
    return { ...candidate, summary, relevance: assessment, business_impact: analyzeBusinessImpact(candidate, assessment) };
  }).sort((a, b) => b.relevance.relevance_score - a.relevance.relevance_score || b.published_at.localeCompare(a.published_at));

  const counts: Record<RelevanceDecision, number> = { include: 0, review: 0, reject: 0 };
  articles.forEach((article) => { counts[article.relevance.relevance_decision] += 1; });
  return { mode: "rule", query: normalizedRequest, provider: provider.name, scanned_at: new Date().toISOString(), total_candidates: articles.length, counts, articles };
}
