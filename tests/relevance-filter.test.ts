import assert from "node:assert/strict";
import test from "node:test";
import type { CandidateArticle } from "../app/domain/article";
import { detectArticleLanguage } from "../app/services/relevance/language-detection";
import { assessRelevance } from "../app/services/relevance/relevance-filter";

function candidate(rawText: string, title = "公开业务动态"): CandidateArticle {
  return {
    id: "test-article",
    company: "示例公司",
    title,
    url: "https://example.com/story",
    source: "公开新闻",
    published_at: "2026-08-16T09:00:00.000Z",
    raw_text: rawText,
  };
}

test("detects Chinese, English, and mixed-language articles", () => {
  assert.equal(detectArticleLanguage("公司宣布推出新的商家增长计划。"), "zh");
  assert.equal(detectArticleLanguage("The company announced a new growth program."), "en");
  assert.equal(detectArticleLanguage("公司启动新的 brand campaign，并增加 paid media 支出。"), "mixed");
});

test("includes a strong Chinese budget, resource, scale, and acquisition signal", () => {
  const { assessment } = assessRelevance(candidate(
    "某平台宣布未来一年投入10亿元用于全国品牌推广、广告投放和商家获客计划。",
    "某平台启动全国增长计划",
  ));
  assert.equal(assessment.budget_directness, 2);
  assert.equal(assessment.business_scale, 2);
  assert.equal(assessment.resource_signal, 2);
  assert.equal(assessment.business_outcome, 2);
  assert.equal(assessment.novelty, 2);
  assert.equal(assessment.relevance_score, 10);
  assert.equal(assessment.relevance_decision, "include");
  assert.match(assessment.relevance_reason, /预算直接性 2\/2：“广告投放”/);
  assert.match(assessment.relevance_reason, /资源信号 2\/2：“投入10亿元”/);
});

test("rejects a routine Chinese navigation update", () => {
  const { assessment } = assessRelevance(candidate(
    "某平台更新了商家后台导航栏，调整了两个菜单的位置。",
    "商家后台导航调整",
  ));
  assert.equal(assessment.budget_directness, 0);
  assert.equal(assessment.resource_signal, 0);
  assert.ok(assessment.business_outcome <= 1);
  assert.ok(assessment.relevance_score <= 3);
  assert.equal(assessment.relevance_decision, "reject");
});

test("removes Chinese negated budget and investment signals", () => {
  const { assessment } = assessRelevance(candidate(
    "公司表示目前没有增加广告预算的计划，也不会新增市场推广投入。",
    "公司回应市场传闻",
  ));
  assert.equal(assessment.budget_directness, 0);
  assert.equal(assessment.resource_signal, 0);
  assert.equal(assessment.relevance_decision, "reject");
});

test("removes a temporarily-unannounced marketing clause before scoring", () => {
  const { assessment } = assessRelevance(candidate(
    "公司在华东多地启用仓配中心并招聘运营人员，暂未公布相关市场推广安排。",
    "华东履约网络调整",
  ));
  assert.equal(assessment.budget_directness, 0);
  assert.equal(assessment.relevance_decision, "review");
});

test("does not treat vehicle deployment as advertising spend", () => {
  const { assessment } = assessRelevance(candidate(
    "公司计划在上海投放1000辆无人配送车。",
    "上海无人配送车计划",
  ));
  assert.equal(assessment.budget_directness, 0);
  assert.equal(assessment.relevance_decision, "reject");
});

test("does not treat putting a system into use as resource investment", () => {
  const { assessment } = assessRelevance(candidate(
    "新的仓储系统已正式投入使用。",
    "仓储系统上线",
  ));
  assert.equal(assessment.resource_signal, 0);
  assert.notEqual(assessment.relevance_decision, "include");
});

test("keeps the existing English high-relevance behavior", () => {
  const { assessment } = assessRelevance(candidate(
    "The company announced a new $48 million merchant acquisition program across three priority markets. It will fund paid media and a 120-person team to drive merchant growth and transaction volume.",
    "Example Co commits $48M to a merchant acquisition program",
  ));
  assert.equal(assessment.relevance_score, 10);
  assert.equal(assessment.relevance_decision, "include");
  assert.equal(assessment.budget_directness, 2);
});

test("uses both Chinese and English rules for mixed-language text", () => {
  const article = candidate(
    "公司宣布启动新的品牌 campaign，未来将增加 paid media 投入。",
    "品牌 campaign 启动",
  );
  assert.equal(detectArticleLanguage(`${article.title}。${article.raw_text}`), "mixed");
  const { assessment } = assessRelevance(article);
  assert.equal(assessment.budget_directness, 2);
  assert.equal(assessment.novelty, 2);
  assert.match(assessment.relevance_reason, /paid media/);
  assert.match(assessment.relevance_reason, /启动/);
});

test("does not include a high score without a credible budget transmission path", () => {
  const { assessment } = assessRelevance(candidate(
    "The company-wide operation opened two regional fulfillment hubs. The capacity update may increase revenue.",
    "Company-wide fulfillment update",
  ));
  assert.ok(assessment.relevance_score >= 6);
  assert.equal(assessment.budget_directness, 0);
  assert.equal(assessment.relevance_decision, "review");
  assert.match(assessment.relevance_reason, /No credible transmission path/);
});

test("does not treat explicitly negated English budget language as evidence", () => {
  const { assessment } = assessRelevance(candidate(
    "A routine interface update changed help links. It does not change pricing, advertising, customer acquisition or commercial features.",
    "Routine interface update",
  ));
  assert.equal(assessment.budget_directness, 0);
  assert.equal(assessment.relevance_decision, "reject");
});
