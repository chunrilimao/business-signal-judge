"use client";

import { useMemo, useState } from "react";
import type { Article, RelevanceDecision } from "../domain/article";
import type { ScanResponse } from "../domain/scan";

const tabs: { id: RelevanceDecision; label: string }[] = [
  { id: "include", label: "Included" },
  { id: "review", label: "Review" },
  { id: "reject", label: "Rejected" },
];

const dimensions: { key: keyof Article["relevance"]; label: string }[] = [
  { key: "budget_directness", label: "Budget directness" },
  { key: "business_scale", label: "Business scale" },
  { key: "resource_signal", label: "Resource signal" },
  { key: "business_outcome", label: "Business outcome" },
  { key: "novelty", label: "Novelty" },
];

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function SignalCard({ article }: { article: Article }) {
  const decision = article.relevance.relevance_decision;
  return (
    <article className={`signal-card card-${decision}`}>
      <div className="card-topline">
        <span className={`decision ${decision}`}>{decision}</span>
        <span className="source">{article.source} · {formatDate(article.published_at)}</span>
        <strong className="score">{article.relevance.relevance_score}<span>/10</span></strong>
      </div>
      <p className="company">{article.company}</p>
      <h3><a href={article.url} target="_blank" rel="noreferrer">{article.title}</a></h3>
      <p className="summary">{article.summary}</p>
      <div className="dimension-grid" aria-label="Relevance dimension scores">
        {dimensions.map(({ key, label }) => (
          <div key={key}><span>{label}</span><b>{article.relevance[key]}<small>/2</small></b></div>
        ))}
      </div>
      <div className={`reason-row ${decision === "reject" ? "single" : ""}`}>
        <div><span>Relevance reason</span><p>{article.relevance.relevance_reason}</p></div>
        {decision !== "reject" && (
          <div className={`impact impact-${article.business_impact.direction}`}>
            <span>Business impact</span>
            <p><b>{article.business_impact.direction}</b> · {article.business_impact.confidence} confidence</p>
            <small>{article.business_impact.reason}</small>
          </div>
        )}
      </div>
    </article>
  );
}

export function RuleResults({ result, isLoading }: { result: ScanResponse; isLoading: boolean }) {
  const [activeTab, setActiveTab] = useState<RelevanceDecision>("include");
  const visibleArticles = useMemo(
    () => result.articles.filter((article) => article.relevance.relevance_decision === activeTab),
    [activeTab, result],
  );

  return (
    <>
      <section className="results-heading">
        <div>
          <p className="eyebrow">Rule baseline</p>
          <h2>{result.total_candidates} candidate signals assessed</h2>
          <p className="query-note">{result.query.company} · 最近 {result.query.days} 天{result.query.keywords ? ` · “${result.query.keywords}”` : ""}</p>
        </div>
        <div className="tabs" role="tablist" aria-label="Rule result filters">
          {tabs.map((tab) => (
            <button key={tab.id} role="tab" aria-selected={activeTab === tab.id} className={activeTab === tab.id ? "active" : ""} onClick={() => setActiveTab(tab.id)}>
              {tab.label} <b>{result.counts[tab.id]}</b>
            </button>
          ))}
        </div>
      </section>
      <section className="card-list" aria-live="polite" aria-busy={isLoading}>
        {!isLoading && visibleArticles.length === 0 ? <div className="empty-card">No {activeTab} signals in this scan.</div> : null}
        {visibleArticles.map((article) => <SignalCard key={article.id} article={article} />)}
      </section>
    </>
  );
}
