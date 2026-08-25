import type { LLMArticleInput, LLMExperimentMetadata, LLMWorkflowResult, TokenUsage } from "../../domain/llm";
import { runDailyWorthinessJudge, DAILY_WORTHINESS_PROMPT_VERSION } from "./daily-worthiness";
import { createDeepSeekClient, DeepSeekClientError, type StructuredJSONClient } from "./deepseek-client";
import { runEvidenceJudge, EVIDENCE_PROMPT_VERSION } from "./evidence-judge";
import { runImpactJudge, IMPACT_PROMPT_VERSION } from "./impact-judge";
import { runRelevanceJudge, RELEVANCE_PROMPT_VERSION } from "./relevance-judge";
import { runScopeGate, SCOPE_GATE_PROMPT_VERSION } from "./scope-gate";

export interface LLMWorkflowDependencies {
  client?: StructuredJSONClient;
  relevanceJudge?: typeof runRelevanceJudge;
  evidenceJudge?: typeof runEvidenceJudge;
  impactJudge?: typeof runImpactJudge;
  scopeGate?: typeof runScopeGate;
  dailyWorthinessJudge?: typeof runDailyWorthinessJudge;
}

function combineUsage(...values: Array<TokenUsage | undefined>): TokenUsage {
  const total = (field: keyof TokenUsage): number | undefined => {
    const present = values.flatMap((value) => value?.[field] === undefined ? [] : [value[field]]);
    return present.length > 0 ? present.reduce((sum, value) => sum + value, 0) : undefined;
  };
  return {
    prompt_tokens: total("prompt_tokens"),
    completion_tokens: total("completion_tokens"),
    total_tokens: total("total_tokens"),
  };
}

function metadata(
  client: StructuredJSONClient,
  actualModel: string,
  promptVersion: LLMExperimentMetadata["prompt_version"],
  apiCalls: number,
  finishReason: LLMExperimentMetadata["finish_reason"],
  ...usage: Array<TokenUsage | undefined>
): LLMExperimentMetadata {
  return {
    provider: client.provider,
    model: actualModel,
    thinking: client.thinking,
    reasoning_effort: client.reasoningEffort,
    temperature: client.temperature,
    api_calls: apiCalls,
    prompt_version: promptVersion,
    ...(finishReason && Object.values(finishReason).some(Boolean) ? { finish_reason: finishReason } : {}),
    ...combineUsage(...usage),
  };
}

export async function runLLMWorkflow(
  article: LLMArticleInput,
  dependencies: LLMWorkflowDependencies = {},
): Promise<LLMWorkflowResult> {
  const client = dependencies.client ?? createDeepSeekClient();
  const relevanceJudge = dependencies.relevanceJudge ?? runRelevanceJudge;
  const evidenceJudge = dependencies.evidenceJudge ?? runEvidenceJudge;
  const impactJudge = dependencies.impactJudge ?? runImpactJudge;
  const scopeGate = dependencies.scopeGate ?? runScopeGate;
  const dailyWorthinessJudge = dependencies.dailyWorthinessJudge ?? runDailyWorthinessJudge;
  const relevanceExecution = await relevanceJudge(article, client);
  const relevance = relevanceExecution.judgment;
  const relevanceModel = relevanceExecution.model ?? client.model;

  if (relevance.decision === "reject") {
    return {
      id: article.id,
      decision: "reject",
      reason: relevance.reason,
      impact: "",
      workflow: { relevance_judge: relevance },
      model: relevanceModel,
      prompt_version: { relevance: RELEVANCE_PROMPT_VERSION },
      metadata: metadata(
        client,
        relevanceModel,
        { relevance: RELEVANCE_PROMPT_VERSION },
        relevanceExecution.apiCalls,
        { relevance: relevanceExecution.finishReason },
        relevanceExecution.usage,
      ),
    };
  }

  let evidenceExecution;
  try {
    evidenceExecution = await evidenceJudge(article, client);
  } catch (error) {
    if (error instanceof DeepSeekClientError) {
      throw new DeepSeekClientError(
        error.code,
        error.message,
        error.retryable,
        error.status,
        relevanceExecution.apiCalls + error.apiCalls,
        combineUsage(relevanceExecution.usage, error.usage),
        error.finishReason,
      );
    }
    throw error;
  }
  const evidence = evidenceExecution.judgment;
  const evidenceModel = evidenceExecution.model ?? relevanceExecution.model ?? client.model;
  if (!evidence.has_business_evidence) {
    return {
      id: article.id,
      decision: "reject",
      reason: evidence.reason,
      impact: "",
      workflow: { relevance_judge: relevance, evidence_judge: evidence },
      model: evidenceModel,
      prompt_version: { relevance: RELEVANCE_PROMPT_VERSION, evidence: EVIDENCE_PROMPT_VERSION },
      metadata: metadata(
        client,
        evidenceModel,
        { relevance: RELEVANCE_PROMPT_VERSION, evidence: EVIDENCE_PROMPT_VERSION },
        relevanceExecution.apiCalls + evidenceExecution.apiCalls,
        { relevance: relevanceExecution.finishReason, evidence: evidenceExecution.finishReason },
        relevanceExecution.usage,
        evidenceExecution.usage,
      ),
    };
  }

  let impactExecution;
  try {
    impactExecution = await impactJudge(article, client);
  } catch (error) {
    if (error instanceof DeepSeekClientError) {
      throw new DeepSeekClientError(
        error.code,
        error.message,
        error.retryable,
        error.status,
        relevanceExecution.apiCalls + evidenceExecution.apiCalls + error.apiCalls,
        combineUsage(relevanceExecution.usage, evidenceExecution.usage, error.usage),
        error.finishReason,
      );
    }
    throw error;
  }
  const impact = impactExecution.judgment;
  let scopeExecution;
  try {
    scopeExecution = await scopeGate(article, evidence, impact, client);
  } catch (error) {
    if (error instanceof DeepSeekClientError) {
      throw new DeepSeekClientError(
        error.code,
        error.message,
        error.retryable,
        error.status,
        relevanceExecution.apiCalls + evidenceExecution.apiCalls + impactExecution.apiCalls + error.apiCalls,
        combineUsage(relevanceExecution.usage, evidenceExecution.usage, impactExecution.usage, error.usage),
        error.finishReason,
      );
    }
    throw error;
  }
  const scope = scopeExecution.judgment;

  let dailyExecution;
  try {
    dailyExecution = await dailyWorthinessJudge(article, impact, scope, client);
  } catch (error) {
    if (error instanceof DeepSeekClientError) {
      throw new DeepSeekClientError(
        error.code,
        error.message,
        error.retryable,
        error.status,
        relevanceExecution.apiCalls + evidenceExecution.apiCalls + impactExecution.apiCalls + scopeExecution.apiCalls + error.apiCalls,
        combineUsage(relevanceExecution.usage, evidenceExecution.usage, impactExecution.usage, scopeExecution.usage, error.usage),
        error.finishReason,
      );
    }
    throw error;
  }
  const dailyWorthiness = dailyExecution.judgment;
  const actualModel = dailyExecution.model ?? scopeExecution.model ?? impactExecution.model ?? evidenceExecution.model ?? relevanceExecution.model ?? client.model;

  return {
    id: article.id,
    decision: dailyWorthiness.decision,
    reason: dailyWorthiness.reason,
    impact: dailyWorthiness.decision === "reject" ? "" : impact.final_reason,
    workflow: { relevance_judge: relevance, evidence_judge: evidence, impact_judge: impact },
    scope,
    daily_worthiness: dailyWorthiness,
    model: actualModel,
    prompt_version: {
      relevance: RELEVANCE_PROMPT_VERSION,
      evidence: EVIDENCE_PROMPT_VERSION,
      impact: IMPACT_PROMPT_VERSION,
      scope: SCOPE_GATE_PROMPT_VERSION,
      daily_worthiness: DAILY_WORTHINESS_PROMPT_VERSION,
    },
    metadata: metadata(
      client,
      actualModel,
      {
        relevance: RELEVANCE_PROMPT_VERSION,
        evidence: EVIDENCE_PROMPT_VERSION,
        impact: IMPACT_PROMPT_VERSION,
        scope: SCOPE_GATE_PROMPT_VERSION,
        daily_worthiness: DAILY_WORTHINESS_PROMPT_VERSION,
      },
      relevanceExecution.apiCalls + evidenceExecution.apiCalls + impactExecution.apiCalls + scopeExecution.apiCalls + dailyExecution.apiCalls,
      {
        relevance: relevanceExecution.finishReason,
        evidence: evidenceExecution.finishReason,
        impact: impactExecution.finishReason,
        scope: scopeExecution.finishReason,
        daily_worthiness: dailyExecution.finishReason,
      },
      relevanceExecution.usage,
      evidenceExecution.usage,
      impactExecution.usage,
      scopeExecution.usage,
      dailyExecution.usage,
    ),
  };
}
