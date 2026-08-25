import type { LLMArticleInput, LLMScanResult, LLMWorkflowResult, WorkflowDecision } from "../../domain/llm";
import type { LLMScanResponse, ScanRequest } from "../../domain/scan";
import { getNewsProvider } from "../../providers/provider-factory";
import { normalizeArticle } from "../normalize-article";
import { runLLMWorkflow } from "./llm-workflow";

export type LLMWorkflowRunner = (article: LLMArticleInput) => Promise<LLMWorkflowResult>;

export async function runLLMMarketScan(
  request: ScanRequest,
  workflowRunner: LLMWorkflowRunner = runLLMWorkflow,
): Promise<LLMScanResponse> {
  const normalizedRequest: Required<ScanRequest> = {
    company: request.company.trim(),
    keywords: request.keywords?.trim() ?? "",
    days: Math.max(1, Math.min(30, Math.round(request.days || 3))),
    mode: "llm_workflow",
  };
  const provider = getNewsProvider();
  const rawArticles = await provider.search(normalizedRequest);
  const results: LLMScanResult[] = [];

  for (const raw of rawArticles) {
    const candidate = normalizeArticle(raw, normalizedRequest.company);
    const workflow = await workflowRunner({
      id: candidate.id,
      company: candidate.company,
      title: candidate.title,
      raw_text: candidate.raw_text,
      source: candidate.source,
    });
    results.push({
      ...workflow,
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

  const counts: Record<WorkflowDecision, number> = { accept: 0, watch: 0, reject: 0 };
  results.forEach((result) => { counts[result.decision] += 1; });
  return {
    mode: "llm_workflow",
    query: normalizedRequest,
    provider: provider.name,
    scanned_at: new Date().toISOString(),
    total_candidates: results.length,
    counts,
    results,
  };
}
