"use client";

import { useMemo, useState } from "react";
import type { LLMScanResult, LLMWorkflowResult, WorkflowDecision } from "../domain/llm";
import type { LLMScanResponse } from "../domain/scan";
import { DECISION_COPY } from "./decision-copy";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

export function WorkflowDebug({ result }: { result: LLMWorkflowResult }) {
  const relevance = result.workflow.relevance_judge;
  const evidence = result.workflow.evidence_judge;
  const impact = result.workflow.impact_judge;
  const scope = result.scope;
  const dailyWorthiness = result.daily_worthiness;
  const metadata = result.metadata;
  return (
    <details className="workflow-debug">
      <summary>Advanced · technical metadata</summary>
      <div className="debug-grid">
        <div><span>Relevance Judge</span><b>{relevance.decision}</b><p>{relevance.reason}</p></div>
        {evidence && <div><span>Evidence Judge</span><b>{evidence.has_business_evidence ? "business evidence" : "no business evidence"} · Level {evidence.evidence_level}</b><p><strong>Type:</strong> {evidence.evidence_type.join(", ") || "—"}</p><p><strong>Evidence:</strong> {evidence.evidence_text || "—"}</p><p>{evidence.reason}</p></div>}
        {impact && <div><span>Impact Judge</span><b>{impact.has_valid_mechanism ? "valid mechanism" : "vetoed"}</b><p><strong>Fact:</strong> {impact.fact || "—"}</p><p><strong>Business:</strong> {impact.business_change || "—"}</p><p><strong>Budget:</strong> {impact.budget_effect || "—"}</p></div>}
        {scope && <div><span>Scope Gate</span><b>{scope.commercial_scope}</b><p>{scope.reason}</p></div>}
        {dailyWorthiness && <div><span>Daily Worthiness</span><b>{dailyWorthiness.decision} · {dailyWorthiness.priority}</b><p>{dailyWorthiness.reason}</p></div>}
        <div>
          <span>Experiment metadata</span>
          <b>{metadata.provider} · {metadata.model}</b>
          <p>Thinking enabled · Reasoning {metadata.reasoning_effort} · Temperature {metadata.temperature}</p>
          <p>Relevance prompt {metadata.prompt_version.relevance}{metadata.prompt_version.evidence ? ` · Evidence ${metadata.prompt_version.evidence}` : ""}{metadata.prompt_version.impact ? ` · Impact ${metadata.prompt_version.impact}` : ""}{metadata.prompt_version.scope ? ` · Scope ${metadata.prompt_version.scope}` : ""}{metadata.prompt_version.daily_worthiness ? ` · Daily ${metadata.prompt_version.daily_worthiness}` : ""} · API calls {metadata.api_calls}</p>
          <p>Finish: relevance {metadata.finish_reason?.relevance ?? "—"}{metadata.prompt_version.evidence ? ` · evidence ${metadata.finish_reason?.evidence ?? "—"}` : ""}{metadata.prompt_version.impact ? ` · impact ${metadata.finish_reason?.impact ?? "—"}` : ""}{metadata.prompt_version.scope ? ` · scope ${metadata.finish_reason?.scope ?? "—"}` : ""}{metadata.prompt_version.daily_worthiness ? ` · daily ${metadata.finish_reason?.daily_worthiness ?? "—"}` : ""}</p>
          <p>Tokens: prompt {metadata.prompt_tokens ?? "—"} · completion {metadata.completion_tokens ?? "—"} · total {metadata.total_tokens ?? "—"}</p>
        </div>
      </div>
    </details>
  );
}

export function WorkflowJourney({ result }: { result: LLMWorkflowResult }) {
  const relevance = result.workflow.relevance_judge;
  const evidence = result.workflow.evidence_judge;
  const impact = result.workflow.impact_judge;
  const scope = result.scope;
  const daily = result.daily_worthiness;
  const finalCopy = DECISION_COPY[result.decision];
  const stages = [
    { name: "Relevance", status: relevance.decision === "accept" ? "In scope" : "Out of scope", detail: relevance.reason, reached: true },
    { name: "Evidence", status: evidence ? `Level ${evidence.evidence_level}` : "Not reached", detail: evidence?.reason ?? "The workflow stopped at an earlier gate.", reached: Boolean(evidence) },
    { name: "Impact Mechanism", status: impact ? (impact.has_valid_mechanism ? "Valid mechanism" : "No valid mechanism") : "Not reached", detail: impact?.final_reason ?? "The workflow stopped at an earlier gate.", reached: Boolean(impact) },
    { name: "Commercial Scope", status: scope ? scope.commercial_scope : "Not reached", detail: scope?.reason ?? "The workflow stopped at an earlier gate.", reached: Boolean(scope) },
    { name: "Daily Worthiness", status: daily ? `${DECISION_COPY[daily.decision].label} · ${daily.priority}` : "Not reached", detail: daily?.reason ?? "The workflow stopped at an earlier gate.", reached: Boolean(daily) },
  ];
  const observedChange = impact?.fact || evidence?.evidence_text || relevance.reason;
  const businessMechanism = impact?.business_change || "No validated business mechanism was established.";
  const commercialImplication = impact?.budget_effect || "No direct commercial implication was validated.";

  return (
    <div className="workflow-journey">
      <div className={`final-decision final-${result.decision}`}>
        <span>Final decision</span><strong>{finalCopy.label}</strong><p>{finalCopy.detail}</p>
      </div>
      <div className="journey-grid">
        {stages.map((stage, index) => (
          <article className={`journey-step ${stage.reached ? "reached" : "not-reached"}`} key={stage.name}>
            <div><span>{String(index + 1).padStart(2, "0")}</span><b>{stage.name}</b></div>
            <strong>{stage.status}</strong><p>{stage.detail}</p>
          </article>
        ))}
      </div>
      <section className="why-it-matters" aria-label="Why this matters">
        <p className="eyebrow">Why this matters</p>
        <div><span>Observed Change</span><p>{observedChange}</p></div><b>→</b>
        <div><span>Business Mechanism</span><p>{businessMechanism}</p></div><b>→</b>
        <div><span>Commercial Implication</span><p>{commercialImplication}</p></div><b>→</b>
        <div><span>Daily Decision</span><p>{finalCopy.label}</p></div>
      </section>
    </div>
  );
}

function LLMResultCard({ result }: { result: LLMScanResult }) {
  return (
    <article className={`signal-card llm-card card-${result.decision}`}>
      <div className="card-topline">
        <span className={`decision ${result.decision}`}>{DECISION_COPY[result.decision].label}</span>
        <span className="source">{result.article.source} · {formatDate(result.article.published_at)}</span>
      </div>
      <p className="company">{result.article.company}</p>
      <h3><a href={result.article.url} target="_blank" rel="noreferrer">{result.article.title}</a></h3>
      <div className="llm-judgment-grid">
        <div><span>判断理由</span><p>{result.reason}</p></div>
        <div><span>影响判断</span><p>{result.impact || "未建立有效的广告/营销预算传导机制。"}</p></div>
      </div>
      <WorkflowDebug result={result} />
    </article>
  );
}

export function LLMResults({ result, isLoading }: { result: LLMScanResponse; isLoading: boolean }) {
  const [activeTab, setActiveTab] = useState<WorkflowDecision>("accept");
  const visible = useMemo(() => result.results.filter((item) => item.decision === activeTab), [activeTab, result]);
  return (
    <>
      <section className="results-heading">
        <div>
          <p className="eyebrow">LLM workflow</p>
          <h2>{result.total_candidates} candidate signals judged</h2>
          <p className="query-note">{result.query.company} · 最近 {result.query.days} 天 · Relevance → Evidence → Impact → Scope → Daily Worthiness</p>
        </div>
        <div className="tabs" role="tablist" aria-label="LLM result filters">
          {(["accept", "watch", "reject"] as const).map((decision) => (
            <button key={decision} role="tab" aria-selected={activeTab === decision} className={activeTab === decision ? "active" : ""} onClick={() => setActiveTab(decision)}>
              {DECISION_COPY[decision].label} <b>{result.counts[decision]}</b>
            </button>
          ))}
        </div>
      </section>
      <section className="card-list" aria-live="polite" aria-busy={isLoading}>
        {!isLoading && visible.length === 0 ? <div className="empty-card">本次扫描没有{activeTab === "accept" ? "接受" : activeTab === "watch" ? "观察" : "拒绝"}结果。</div> : null}
        {visible.map((item) => <LLMResultCard key={item.id} result={item} />)}
      </section>
    </>
  );
}
