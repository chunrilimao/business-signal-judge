"use client";

import { useMemo, useState } from "react";
import type { LLMDecision, PureLLMResult, PureLLMScanResult } from "../domain/llm";
import type { PureLLMScanResponse } from "../domain/scan";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

export function PureLLMDebug({ result }: { result: PureLLMResult }) {
  const metadata = result.metadata;
  return (
    <details className="workflow-debug">
      <summary>Debug · Pure LLM metadata</summary>
      <div className="debug-grid"><div><span>Structured output</span><b>{metadata.provider} · {metadata.model}</b><p>Thinking enabled · Reasoning {metadata.reasoning_effort} · Temperature {metadata.temperature}</p><p>Prompt {metadata.prompt_version} · API calls {metadata.api_calls} · Finish {metadata.finish_reason ?? "—"}</p><p>Tokens: prompt {metadata.prompt_tokens ?? "—"} · completion {metadata.completion_tokens ?? "—"} · total {metadata.total_tokens ?? "—"}</p></div></div>
    </details>
  );
}

function PureResultCard({ result }: { result: PureLLMScanResult }) {
  return (
    <article className={`signal-card llm-card card-${result.decision}`}>
      <div className="card-topline">
        <span className={`decision ${result.decision}`}>{result.decision === "accept" ? "接受" : "不接受"}</span>
        <span className="source">{result.article.source} · {formatDate(result.article.published_at)}</span>
      </div>
      <p className="company">{result.article.company}</p>
      <h3><a href={result.article.url} target="_blank" rel="noreferrer">{result.article.title}</a></h3>
      <div className="llm-judgment-grid">
        <div><span>判断理由</span><p>{result.reason}</p></div>
        <div><span>影响判断</span><p>{result.impact || "未接受，不生成影响判断。"}</p></div>
      </div>
      <PureLLMDebug result={result} />
    </article>
  );
}

export function PureLLMResults({ result, isLoading }: { result: PureLLMScanResponse; isLoading: boolean }) {
  const [activeTab, setActiveTab] = useState<LLMDecision>("accept");
  const visible = useMemo(() => result.results.filter((item) => item.decision === activeTab), [activeTab, result]);
  return (
    <>
      <section className="results-heading">
        <div><p className="eyebrow">Pure LLM</p><h2>{result.total_candidates} candidate signals judged</h2><p className="query-note">{result.query.company} · 最近 {result.query.days} 天 · Single DeepSeek call</p></div>
        <div className="tabs" role="tablist" aria-label="Pure LLM result filters">
          {(["accept", "reject"] as const).map((decision) => <button key={decision} role="tab" aria-selected={activeTab === decision} className={activeTab === decision ? "active" : ""} onClick={() => setActiveTab(decision)}>{decision === "accept" ? "接受" : "不接受"} <b>{result.counts[decision]}</b></button>)}
        </div>
      </section>
      <section className="card-list" aria-live="polite" aria-busy={isLoading}>
        {!isLoading && visible.length === 0 ? <div className="empty-card">本次扫描没有{activeTab === "accept" ? "接受" : "拒绝"}结果。</div> : null}
        {visible.map((item) => <PureResultCard key={item.id} result={item} />)}
      </section>
    </>
  );
}
