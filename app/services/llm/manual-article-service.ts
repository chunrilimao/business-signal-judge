import type { LLMArticleInput, LLMWorkflowResult, PureLLMResult } from "../../domain/llm";
import { runLLMWorkflow } from "./llm-workflow";
import { runPureLLM } from "./pure-llm";

export type ManualLLMMode = "pure_llm" | "llm_workflow";
export type ManualArticleResult = PureLLMResult | LLMWorkflowResult;

export interface ManualArticleDependencies {
  pureLLMRunner?: (article: LLMArticleInput) => Promise<PureLLMResult>;
  workflowRunner?: (article: LLMArticleInput) => Promise<LLMWorkflowResult>;
}

export async function runManualArticle(
  mode: ManualLLMMode,
  article: LLMArticleInput,
  dependencies: ManualArticleDependencies = {},
): Promise<ManualArticleResult> {
  return mode === "pure_llm"
    ? (dependencies.pureLLMRunner ?? runPureLLM)(article)
    : (dependencies.workflowRunner ?? runLLMWorkflow)(article);
}
