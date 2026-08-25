import type { CandidateArticle, RelevanceAssessment, Score } from "../../domain/article";
import { detectArticleLanguage, type ArticleLanguage } from "./language-detection";
import { DIMENSION_LABELS, RELEVANCE_CONFIG } from "./relevance-config";
import { getSignalRules, RELEVANCE_DIMENSIONS, type RelevanceDimension, type SignalRule } from "./rules";
import { prepareTextForSignalExtraction } from "./text-preprocessing";

interface DimensionResult {
  score: Score;
  evidence?: string;
}

function matchRule(text: string, rule: SignalRule): string | undefined {
  const phrase = rule.phrases?.find((candidate) => text.includes(candidate));
  if (phrase) return phrase;
  for (const pattern of rule.patterns ?? []) {
    const match = text.match(pattern);
    if (match?.[0]) return match[0];
  }
  return undefined;
}

function scoreDimension(text: string, rules: readonly SignalRule[]): DimensionResult {
  for (const rule of rules) {
    const evidence = matchRule(text, rule);
    if (evidence) return { score: rule.score, evidence };
  }
  return { score: 0 };
}

function hasBudgetPath(text: string, phrases: readonly string[], patterns: readonly RegExp[]): boolean {
  return phrases.some((phrase) => text.includes(phrase)) || patterns.some((pattern) => pattern.test(text));
}

function sentenceSummary(text: string): string {
  const firstTwo = text.match(/[^。！？.!?]+[。！？.!?]+/gu)?.slice(0, 2).join(" ") ?? text;
  return firstTwo.trim().slice(0, 320);
}

function buildReason(
  results: Record<RelevanceDimension, DimensionResult>,
  budgetPathExists: boolean,
  language: ArticleLanguage,
): string {
  const labels = language === "en" ? DIMENSION_LABELS.en : DIMENSION_LABELS.zh;
  const signals = RELEVANCE_DIMENSIONS
    .filter((dimension) => results[dimension].score > 0)
    .map((dimension) => {
      const result = results[dimension];
      return `${labels[dimension]} ${result.score}/2${result.evidence ? `：“${result.evidence}”` : ""}`;
    });

  if (signals.length === 0) {
    return language === "en"
      ? "No material budget, resource, operating outcome, scale, or novelty signal was found."
      : "未发现明确的预算、资源、经营结果、业务规模或新颖性信号。";
  }

  const missingPath = results.budget_directness.score === 0 && !budgetPathExists;
  if (language === "en") {
    return `Key signals: ${signals.join("; ")}.${missingPath ? " No credible transmission path to advertising, marketing, acquisition, or commercial budget was found." : ""}`;
  }
  return `关键信号：${signals.join("；")}。${missingPath ? "未发现明确的广告、营销、获客或商业化预算传导路径。" : ""}`;
}

export function assessRelevance(article: CandidateArticle): { assessment: RelevanceAssessment; summary: string } {
  const rawScoringText = `${article.title}。${article.raw_text}`.toLowerCase();
  const language = detectArticleLanguage(rawScoringText);
  const text = prepareTextForSignalExtraction(rawScoringText, language);
  const rules = getSignalRules(language);

  const results = Object.fromEntries(
    RELEVANCE_DIMENSIONS.map((dimension) => [dimension, scoreDimension(text, rules.dimensions[dimension])]),
  ) as Record<RelevanceDimension, DimensionResult>;

  const score = RELEVANCE_DIMENSIONS.reduce((total, dimension) => total + results[dimension].score, 0);
  const budgetPathExists = hasBudgetPath(text, rules.budgetPathPhrases, rules.budgetPathPatterns ?? []);
  let decision: RelevanceAssessment["relevance_decision"] = score >= RELEVANCE_CONFIG.thresholds.include
    ? "include"
    : score >= RELEVANCE_CONFIG.thresholds.review ? "review" : "reject";

  if (
    decision === "include" &&
    RELEVANCE_CONFIG.constraints.requireBudgetPathWhenDirectnessIsZero &&
    results.budget_directness.score === 0 &&
    !budgetPathExists
  ) decision = "review";

  return {
    assessment: {
      budget_directness: results.budget_directness.score,
      business_scale: results.business_scale.score,
      resource_signal: results.resource_signal.score,
      business_outcome: results.business_outcome.score,
      novelty: results.novelty.score,
      relevance_score: score,
      relevance_decision: decision,
      relevance_reason: buildReason(results, budgetPathExists, language),
    },
    summary: sentenceSummary(article.raw_text),
  };
}
