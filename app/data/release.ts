export const DEMO_RELEASE = {
  name: "Business Signal Judge",
  version: "Demo Release v1",
  workflow: {
    relevance: "v2.1",
    evidence: "v1.2",
    impact: "v3.3",
    scope: "v1",
    dailyWorthiness: "v1.1",
  },
  evaluation: {
    corePrecision: 0.9,
    coreRecall: 0.72,
    coreF1: 0.8,
    capturePrecision: 0.833,
    captureRecall: 0.862,
    captureF1: 0.847,
    exactAccuracy: 0.639,
    macroF1: 0.512,
    holdoutSize: 36,
    developmentSize: 40,
  },
} as const;
