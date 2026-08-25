import assert from "node:assert/strict";
import test from "node:test";
import { MockProvider } from "../app/providers/mock-provider";
import { runMarketScan } from "../app/services/scan-service";

test("runs the complete mock pipeline with all decision buckets", async () => {
  process.env.NEWS_PROVIDER = "mock";
  const result = await runMarketScan({ company: "Example Co", keywords: "growth", days: 3 });
  assert.equal(result.provider, "MockProvider");
  assert.ok(result.total_candidates > 0);
  assert.ok(result.counts.include > 0);
  assert.ok(result.counts.review > 0);
  assert.ok(result.counts.reject > 0);
  assert.equal(result.articles.length, result.total_candidates);
  assert.ok(result.articles.every((article) => article.company === "Example Co"));
});

test("adds business impact only for retained decisions", async () => {
  const result = await runMarketScan({ company: "Example Co", days: 3 });
  const rejected = result.articles.filter((article) => article.relevance.relevance_decision === "reject");
  const retained = result.articles.filter((article) => article.relevance.relevance_decision !== "reject");
  assert.ok(rejected.every((article) => article.business_impact.confidence === "low"));
  assert.ok(retained.every((article) => article.business_impact.reason.length > 20));
});

test("keeps search keywords out of article content and relevance scores", async () => {
  const provider = new MockProvider();
  const requests = ["", "广告投放", "paid media"].map((keywords) => ({ company: "示例平台", keywords, days: 3 }));
  const rawResults = await Promise.all(requests.map((request) => provider.search(request)));
  const contentOnly = rawResults.map((articles) => articles.map(({ headline, body, publisher }) => ({ headline, body, publisher })));

  assert.deepEqual(contentOnly[1], contentOnly[0]);
  assert.deepEqual(contentOnly[2], contentOnly[0]);
  assert.ok(rawResults.flat().every((article) => !article.body.includes("Retrieval keywords:")));

  const scans = await Promise.all(requests.map((request) => runMarketScan(request)));
  const scoreVectors = scans.map((scan) => scan.articles.map((article) => ({
    id: article.id,
    budget_directness: article.relevance.budget_directness,
    business_scale: article.relevance.business_scale,
    resource_signal: article.relevance.resource_signal,
    business_outcome: article.relevance.business_outcome,
    novelty: article.relevance.novelty,
    relevance_score: article.relevance.relevance_score,
    relevance_decision: article.relevance.relevance_decision,
  })));
  assert.deepEqual(scoreVectors[1], scoreVectors[0]);
  assert.deepEqual(scoreVectors[2], scoreVectors[0]);
  assert.deepEqual(scans.map((scan) => scan.query.keywords), ["", "广告投放", "paid media"]);
});
