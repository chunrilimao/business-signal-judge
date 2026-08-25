import type { LanguageSignalRules } from "./types";

export const EN_RULES: LanguageSignalRules = {
  dimensions: {
    budget_directness: [
      { score: 2, phrases: ["marketing budget", "paid media", "advertising partnership", "brand campaign", "co-marketing", "merchant acquisition program", "customer acquisition program", "promotional spending", "sponsored product"] },
      { score: 1, phrases: ["referral credit", "reward point", "loyalty", "advertiser", "promotion", "commercial revenue"] },
    ],
    business_scale: [
      { score: 2, phrases: ["company-wide", "core business", "three priority markets", "national", "largest seller tier", "regional fulfillment hubs"] },
      { score: 1, phrases: ["partnership", "one city", "limited pilot", "regional", "product line", "seller tier"] },
    ],
    resource_signal: [
      { score: 2, phrases: ["$48 million", "plans to hire 300", "120-person", "fund onboarding", "opened two", "commits $"] },
      { score: 1, phrases: ["hire", "investment", "credits", "capacity", "fund a broader", "new channel"] },
    ],
    business_outcome: [
      { score: 2, phrases: ["platform revenue", "transaction volume", "merchant growth", "customer acquisition", "merchant retention", "commercial revenue stream"] },
      { score: 1, phrases: ["conversion", "advertiser reach", "engagement", "customer", "seller", "revenue"] },
    ],
    novelty: [
      { score: 2, phrases: ["announced a new", "will raise", "opened two", "expanded its", "new commercial", "next month"] },
      { score: 1, phrases: ["started a limited", "pilot", "released", "update", "published"] },
    ],
  },
  budgetPathPhrases: [
    "advertising",
    "marketing",
    "customer acquisition",
    "merchant acquisition",
    "advertiser",
    "promotional spending",
    "paid media",
    "co-marketing",
    "referral credit",
    "sponsored product",
    "commercialization",
  ],
};
