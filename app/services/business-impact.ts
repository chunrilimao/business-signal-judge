import type { BusinessImpact, CandidateArticle, RelevanceAssessment } from "../domain/article";

const negativeTerms = ["raise marketplace fees", "reduce merchant retention", "cut", "close", "decline"];
const positiveTerms = ["growth", "increase", "expansion", "expanded", "new channel", "improve", "faster"];

export function analyzeBusinessImpact(article: CandidateArticle, relevance: RelevanceAssessment): BusinessImpact {
  if (relevance.relevance_decision === "reject") {
    return { direction: "unclear", reason: "Impact analysis is skipped for rejected information.", confidence: "low" };
  }
  const text = `${article.title} ${article.raw_text}`.toLowerCase();
  const hasNegative = negativeTerms.some((term) => text.includes(term));
  const hasPositive = positiveTerms.some((term) => text.includes(term));
  const direction: BusinessImpact["direction"] = hasNegative && !hasPositive ? "negative" : hasPositive && !hasNegative ? "positive" : hasNegative && hasPositive ? "neutral" : "unclear";
  const confidence: BusinessImpact["confidence"] = relevance.relevance_score >= 7 ? "high" : relevance.relevance_score >= 4 ? "medium" : "low";
  const reason = direction === "positive"
    ? "The event adds resources, reach, or capacity with a plausible path to growth or commercial revenue."
    : direction === "negative"
      ? "The event may pressure merchant economics, retention, or downstream promotional spending."
      : direction === "neutral"
        ? "The event creates both commercial upside and operating or retention risk."
        : "The available public facts do not establish a reliable business impact direction.";
  return { direction, reason, confidence };
}
