import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { DECISION_COPY } from "../app/components/decision-copy";
import { DEMO_CASES } from "../app/data/demo-cases";
import { DEMO_RELEASE } from "../app/data/release";
import { DAILY_WORTHINESS_PROMPT_VERSION } from "../app/services/llm/daily-worthiness";
import { EVIDENCE_PROMPT_VERSION } from "../app/services/llm/evidence-judge";
import { IMPACT_PROMPT_VERSION } from "../app/services/llm/impact-judge";
import { RELEVANCE_PROMPT_VERSION } from "../app/services/llm/relevance-judge";
import { SCOPE_GATE_PROMPT_VERSION } from "../app/services/llm/scope-gate";

test("Demo Release decision copy keeps Watch out of the daily and avoids a review queue", () => {
  assert.deepEqual(DECISION_COPY, {
    accept: { label: "Include in Daily", detail: "自动进入当日日报" },
    watch: { label: "Hold", detail: "边界商业信号，当前不进入日报" },
    reject: { label: "Filtered", detail: "自动过滤" },
  });
  assert.doesNotMatch(JSON.stringify(DECISION_COPY), /human review|analyst review|required review/i);
});

test("Example cases only provide article prefill and separate reference interpretation", () => {
  assert.ok(DEMO_CASES.length >= 6 && DEMO_CASES.length <= 8);
  const allowedKeys = ["category", "company", "id", "raw_text", "reference_interpretation", "source", "title"];
  for (const item of DEMO_CASES) {
    assert.deepEqual(Object.keys(item).sort(), allowedKeys);
    assert.ok(item.company.length >= 2);
    assert.ok(item.raw_text.length >= 10);
    assert.equal("decision" in item, false);
    assert.equal("reason" in item, false);
    assert.equal("impact" in item, false);
    assert.equal("model_output" in item, false);
  }
  assert.ok(DEMO_CASES.some((item) => item.category === "strong"));
  assert.ok(DEMO_CASES.some((item) => item.category === "boundary"));
  assert.ok(DEMO_CASES.some((item) => item.category === "filtered"));
});

test("displayed frozen versions match the actual Judge modules", () => {
  assert.deepEqual(DEMO_RELEASE.workflow, {
    relevance: RELEVANCE_PROMPT_VERSION,
    evidence: EVIDENCE_PROMPT_VERSION,
    impact: IMPACT_PROMPT_VERSION,
    scope: SCOPE_GATE_PROMPT_VERSION,
    dailyWorthiness: DAILY_WORTHINESS_PROMPT_VERSION,
  });
});

test("public environment template exposes only the three documented server variables", () => {
  const env = fs.readFileSync(".env.example", "utf8").trim().split("\n");
  assert.deepEqual(env, ["DEEPSEEK_API_KEY=", "DEEPSEEK_BASE_URL=", "DEEPSEEK_MODEL="]);
});
