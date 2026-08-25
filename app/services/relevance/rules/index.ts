import type { ArticleLanguage } from "../language-detection";
import { EN_RULES } from "./en";
import type { LanguageSignalRules } from "./types";
import { ZH_RULES } from "./zh";

export type { LanguageSignalRules, RelevanceDimension, SignalRule } from "./types";
export { RELEVANCE_DIMENSIONS } from "./types";

function combineRules(primary: LanguageSignalRules, secondary: LanguageSignalRules): LanguageSignalRules {
  const dimensions: LanguageSignalRules["dimensions"] = {
    budget_directness: [...primary.dimensions.budget_directness, ...secondary.dimensions.budget_directness],
    business_scale: [...primary.dimensions.business_scale, ...secondary.dimensions.business_scale],
    resource_signal: [...primary.dimensions.resource_signal, ...secondary.dimensions.resource_signal],
    business_outcome: [...primary.dimensions.business_outcome, ...secondary.dimensions.business_outcome],
    novelty: [...primary.dimensions.novelty, ...secondary.dimensions.novelty],
  };

  return {
    dimensions,
    budgetPathPhrases: [...primary.budgetPathPhrases, ...secondary.budgetPathPhrases],
    budgetPathPatterns: [...(primary.budgetPathPatterns ?? []), ...(secondary.budgetPathPatterns ?? [])],
  };
}

const MIXED_RULES = combineRules(ZH_RULES, EN_RULES);

export function getSignalRules(language: ArticleLanguage): LanguageSignalRules {
  if (language === "zh") return ZH_RULES;
  if (language === "en") return EN_RULES;
  return MIXED_RULES;
}
