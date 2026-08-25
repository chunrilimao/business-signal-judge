"use client";

import { useState } from "react";
import type { BatchArticleInput, BatchEvaluationResponse, BatchMode, BatchPrediction } from "../domain/batch";
import { hasUnattributedRetries, isBatchPrediction, parseBatchArticles, pathApiCalls } from "./batch-evaluation-utils";

const PLACEHOLDER = `[
  {
    "id": "news-001",
    "company": "某公司",
    "title": "公开新闻标题",
    "raw_text": "在这里粘贴公开新闻正文。",
    "source": "公开媒体"
  }
]`;

function responseError(value: unknown): string {
  if (typeof value !== "object" || value === null) return "Batch request failed.";
  const error = (value as { error?: unknown }).error;
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") return error.message;
  return "Batch request failed.";
}

function downloadJSON(response: BatchEvaluationResponse) {
  const blob = new Blob([JSON.stringify(response, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${response.mode}-batch-results.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function ResultCard({ item, retriesUnattributed }: { item: BatchPrediction; retriesUnattributed: boolean }) {
  const apiCalls = pathApiCalls(item);
  return (
    <article className="batch-result-card">
      <div className="batch-result-topline">
        <code>{item.id}</code>
        <span className={`decision ${item.decision}`}>{item.decision}</span>
      </div>
      <dl className="batch-result-body">
        <div><dt>Reason</dt><dd>{item.reason}</dd></div>
        <div><dt>Impact</dt><dd>{item.impact || "—"}</dd></div>
      </dl>
      {item.mode === "llm_workflow" && (
        <div className="batch-workflow-fields">
          <span>relevance_decision <b>{item.relevance_decision ?? "—"}</b></span>
          <span>evidence_valid <b>{item.evidence_valid === null || item.evidence_valid === undefined ? "—" : String(item.evidence_valid)}</b></span>
          <span>impact_called <b>{String(item.impact_called ?? false)}</b></span>
          <span>impact_valid <b>{item.impact_valid === null || item.impact_valid === undefined ? "—" : String(item.impact_valid)}</b></span>
          <span>commercial_scope <b>{item.commercial_scope ?? "—"}</b></span>
          <span>daily_priority <b>{item.daily_priority ?? "—"}</b></span>
        </div>
      )}
      <div className="batch-token-row">
        <span>api_calls <b>{retriesUnattributed ? `≥${apiCalls}` : apiCalls}</b></span>
        <span>prompt <b>{item.prompt_tokens}</b></span>
        <span>completion <b>{item.completion_tokens}</b></span>
        <span>total <b>{item.total_tokens}</b></span>
      </div>
    </article>
  );
}

function BatchResults({ response, onCopy, copyState }: { response: BatchEvaluationResponse; onCopy: () => void; copyState: string }) {
  const retriesUnattributed = hasUnattributedRetries(response);
  return (
    <section className="batch-output" aria-label={`${response.mode} batch results`}>
      <div className="batch-output-heading">
        <div><p className="eyebrow">{response.mode === "pure_llm" ? "Pure LLM" : "LLM Workflow"}</p><h3>Completed {response.summary.total_articles} / {response.summary.total_articles}</h3></div>
        <div className="batch-export-actions">
          <button type="button" onClick={onCopy}>{copyState || "Copy Results JSON"}</button>
          <button type="button" onClick={() => downloadJSON(response)}>Download Results JSON</button>
        </div>
      </div>
      <div className="batch-summary-grid">
        {Object.entries(response.summary).map(([key, value]) => <div key={key}><span>{key}</span><b>{value}</b></div>)}
      </div>
      {retriesUnattributed && <p className="batch-note">Batch summary 包含重试请求；API 未返回逐条重试归属，因此逐条 api_calls 显示为最低调用次数。</p>}
      <div className="batch-result-list">
        {response.results.map((item, index) => isBatchPrediction(item)
          ? <ResultCard key={`${item.id}-${index}`} item={item} retriesUnattributed={retriesUnattributed} />
          : <article className="batch-result-card batch-failure" key={`${item.id}-${index}`}><div className="batch-result-topline"><code>{item.id}</code><span className="decision reject">error</span></div><p><b>{item.error.code}</b> · {item.error.message}</p></article>)}
      </div>
    </section>
  );
}

export function BatchEvaluation() {
  const [input, setInput] = useState(PLACEHOLDER);
  const [lockedArticles, setLockedArticles] = useState<BatchArticleInput[] | null>(null);
  const [runningMode, setRunningMode] = useState<BatchMode | null>(null);
  const [results, setResults] = useState<Partial<Record<BatchMode, BatchEvaluationResponse>>>({});
  const [error, setError] = useState("");
  const [copyState, setCopyState] = useState<Partial<Record<BatchMode, string>>>({});

  async function run(mode: BatchMode) {
    setError("");
    let articles = lockedArticles;
    try {
      if (!articles) {
        articles = parseBatchArticles(input);
        setLockedArticles(articles);
      }
      setRunningMode(mode);
      const response = await fetch("/api/llm/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, articles }),
      });
      const data = await response.json() as BatchEvaluationResponse | unknown;
      if (!response.ok) throw new Error(responseError(data));
      setResults((current) => ({ ...current, [mode]: data as BatchEvaluationResponse }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Batch request failed.");
    } finally {
      setRunningMode(null);
    }
  }

  async function copy(response: BatchEvaluationResponse) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(response, null, 2));
      setCopyState((current) => ({ ...current, [response.mode]: "Copied" }));
    } catch {
      setCopyState((current) => ({ ...current, [response.mode]: "Copy failed" }));
    }
  }

  function reset() {
    setLockedArticles(null);
    setResults({});
    setError("");
    setCopyState({});
  }

  const total = lockedArticles?.length ?? 0;
  return (
    <section className="batch-evaluation" aria-labelledby="batch-evaluation-title">
      <div className="batch-heading">
        <div><p className="eyebrow">Local experiment tool</p><h2 id="batch-evaluation-title">Batch Evaluation</h2><p>直接提交到现有 <code>POST /api/llm/batch</code>；不经过 MockProvider、Rule 或 Gold Label。</p></div>
        {lockedArticles && <button className="batch-reset" type="button" onClick={reset} disabled={runningMode !== null}>Reset dataset</button>}
      </div>
      <label className="batch-input-label">
        <span>Article JSON array · only id / company / title / raw_text / source</span>
        <textarea value={input} onChange={(event) => setInput(event.target.value)} rows={14} spellCheck={false} disabled={lockedArticles !== null || runningMode !== null} />
      </label>
      {lockedArticles && <p className="batch-lock-note">Dataset locked · {lockedArticles.length} articles. 两种模式将复用这一份完全相同的数组。</p>}
      <div className="batch-actions">
        <button type="button" onClick={() => void run("pure_llm")} disabled={runningMode !== null || Boolean(results.pure_llm)}>{runningMode === "pure_llm" ? "Running Pure LLM…" : results.pure_llm ? "Pure LLM completed" : "Run Pure LLM Batch"}</button>
        <button type="button" onClick={() => void run("llm_workflow")} disabled={runningMode !== null || Boolean(results.llm_workflow)}>{runningMode === "llm_workflow" ? "Running Workflow…" : results.llm_workflow ? "Workflow completed" : "Run LLM Workflow Batch"}</button>
        {runningMode && <span className="batch-progress" role="status">Submitted {total} / {total} · waiting for batch response</span>}
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {results.pure_llm && <BatchResults response={results.pure_llm} onCopy={() => void copy(results.pure_llm!)} copyState={copyState.pure_llm ?? ""} />}
      {results.llm_workflow && <BatchResults response={results.llm_workflow} onCopy={() => void copy(results.llm_workflow!)} copyState={copyState.llm_workflow ?? ""} />}
    </section>
  );
}
