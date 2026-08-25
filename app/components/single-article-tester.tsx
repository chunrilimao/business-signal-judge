"use client";

import { useState, type FormEvent } from "react";
import type { LLMWorkflowResult, PureLLMResult } from "../domain/llm";
import type { ManualLLMMode } from "../services/llm/manual-article-service";
import { DEMO_CASES } from "../data/demo-cases";
import { DECISION_COPY } from "./decision-copy";
import { WorkflowDebug, WorkflowJourney } from "./llm-results";
import { PureLLMDebug } from "./pure-llm-results";

function errorMessage(data: unknown): string {
  if (typeof data !== "object" || data === null) return "单条判断失败。";
  const value = data as { error?: string | { message?: string } };
  return typeof value.error === "string" ? value.error : value.error?.message ?? "单条判断失败。";
}

export function SingleArticleTester({ mode, demo = false }: { mode: ManualLLMMode; demo?: boolean }) {
  const initial = demo ? DEMO_CASES[0] : null;
  const [company, setCompany] = useState(initial?.company ?? "示例平台");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [articleText, setArticleText] = useState(initial?.raw_text ?? "");
  const [source, setSource] = useState(initial?.source ?? "");
  const [selectedCase, setSelectedCase] = useState(initial?.id ?? "");
  const [result, setResult] = useState<LLMWorkflowResult | PureLLMResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/llm/judge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, company, title, article_text: articleText, source }),
      });
      const data = await response.json() as LLMWorkflowResult | PureLLMResult | unknown;
      if (!response.ok) throw new Error(errorMessage(data));
      setResult(data as LLMWorkflowResult | PureLLMResult);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "单条判断失败。");
    } finally {
      setLoading(false);
    }
  }

  function selectCase(id: string) {
    const example = DEMO_CASES.find((item) => item.id === id);
    if (!example) return;
    setSelectedCase(id);
    setCompany(example.company);
    setTitle(example.title);
    setArticleText(example.raw_text);
    setSource(example.source);
    setResult(null);
    setError("");
  }

  const selectedInterpretation = DEMO_CASES.find((item) => item.id === selectedCase)?.reference_interpretation;

  return (
    <section className={`manual-tester ${demo ? "demo-tester" : ""}`}>
      <div className="manual-heading"><div><p className="eyebrow">Single article</p><h2>{demo ? "Analyze a business signal" : "手动测试一条公开新闻"}</h2></div><p>只发送公司、标题、正文和来源；不会发送 Rule 分数、标签或其他模式结果。</p></div>
      {demo && (
        <div className="example-cases" aria-label="Example articles">
          <div className="example-title"><strong>Example Articles</strong><span>Cases only prefill the article. Every analysis runs the live frozen Workflow.</span></div>
          <div className="case-buttons">
            {DEMO_CASES.map((item) => <button type="button" className={selectedCase === item.id ? `active ${item.category}` : item.category} key={item.id} onClick={() => selectCase(item.id)}>{item.title}</button>)}
          </div>
          {selectedInterpretation && <p className="reference-interpretation"><span>Reference interpretation</span>{selectedInterpretation} <em>Live model output may differ.</em></p>}
        </div>
      )}
      <form onSubmit={submit}>
        <div className="manual-row">
          <label><span>Company</span><input value={company} onChange={(event) => setCompany(event.target.value)} required /></label>
          <label><span>Source <em>optional</em></span><input value={source} onChange={(event) => setSource(event.target.value)} /></label>
        </div>
        <label><span>Title</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="新闻标题" required /></label>
        <label><span>Article text</span><textarea value={articleText} onChange={(event) => setArticleText(event.target.value)} placeholder="粘贴公开新闻正文" rows={6} required /></label>
        <button type="submit" disabled={loading}>{loading ? "Analyzing…" : demo ? "Analyze Signal" : mode === "pure_llm" ? "Run Pure LLM" : "Run LLM Workflow"}<span aria-hidden="true"> →</span></button>
      </form>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {result && <div className={`manual-result ${result.decision}`}>{"workflow" in result ? <><WorkflowJourney result={result} /><WorkflowDebug result={result} /></> : <><span>{DECISION_COPY[result.decision].label}</span><h3>{result.reason}</h3><p>{result.impact || "No commercial impact generated."}</p><PureLLMDebug result={result} /></>}</div>}
    </section>
  );
}
