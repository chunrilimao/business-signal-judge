"use client";

import { useCallback, useState, type FormEvent } from "react";
import type { LLMScanResponse, MarketScanResponse, PureLLMScanResponse, ScanMode, ScanResponse } from "../domain/scan";
import { LLMResults } from "./llm-results";
import { PureLLMResults } from "./pure-llm-results";
import { RuleResults } from "./rule-results";
import { SingleArticleTester } from "./single-article-tester";
import { BatchEvaluation } from "./batch-evaluation";

function errorMessage(data: unknown): string {
  if (typeof data !== "object" || data === null) return "Scan failed.";
  const value = data as { error?: string | { message?: string } };
  return typeof value.error === "string" ? value.error : value.error?.message ?? "Scan failed.";
}

export function MarketScanApp({ initialResult }: { initialResult: ScanResponse }) {
  const [mode, setMode] = useState<ScanMode>("rule");
  const [company, setCompany] = useState("Northstar Commerce");
  const [keywords, setKeywords] = useState("");
  const [days, setDays] = useState(3);
  const [ruleResult, setRuleResult] = useState<ScanResponse>(initialResult);
  const [pureLLMResult, setPureLLMResult] = useState<PureLLMScanResponse | null>(null);
  const [llmResult, setLLMResult] = useState<LLMScanResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const runScan = useCallback(async (query: { company: string; keywords: string; days: number; mode: ScanMode }) => {
    setIsLoading(true);
    setError("");
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(query),
      });
      const data = await response.json() as MarketScanResponse | unknown;
      if (!response.ok) throw new Error(errorMessage(data));
      const scanResult = data as MarketScanResponse;
      if (scanResult.mode === "rule") setRuleResult(scanResult);
      else if (scanResult.mode === "pure_llm") setPureLLMResult(scanResult);
      else setLLMResult(scanResult);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Scan failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (company.trim().length < 2) { setError("Enter a company name with at least 2 characters."); return; }
    void runScan({ company, keywords, days, mode });
  }

  const activeResult = mode === "rule" ? ruleResult : mode === "pure_llm" ? pureLLMResult : llmResult;
  const modeDescription = mode === "rule"
    ? "V1.1 中文优先规则；不调用模型。"
    : mode === "pure_llm"
      ? "单次 DeepSeek 调用；不读取 Rule 或 Workflow 输出。"
      : "冻结五阶段 Workflow；不读取 Rule 或 Pure LLM 输出。";

  return (
    <main className="app-shell">
      <header className="masthead">
        <div><p className="eyebrow">Advanced · Evaluation tools</p><h1>Inspect experimental paths.</h1><p className="lede">Rule Baseline、Pure LLM control、Mock Scan 与 Batch Evaluation 保留在开发工具区；产品 Demo 默认只运行冻结的五阶段 Workflow。</p></div>
        <div className="status-pill"><span /> {activeResult?.provider ?? "MockProvider"} ready</div>
      </header>

      <section className="mode-bar" aria-label="Judgment mode">
        <div className="mode-switch">
          <button className={mode === "rule" ? "active" : ""} onClick={() => { setMode("rule"); setError(""); }}>Rule Baseline</button>
          <button className={mode === "pure_llm" ? "active" : ""} onClick={() => { setMode("pure_llm"); setError(""); }}>Pure LLM</button>
          <button className={mode === "llm_workflow" ? "active" : ""} onClick={() => { setMode("llm_workflow"); setError(""); }}>LLM Workflow</button>
        </div>
        <p>{modeDescription}</p>
      </section>

      <form className="search-panel" aria-label="Market scan search" onSubmit={handleSubmit}>
        <label><span>Company</span><input value={company} onChange={(event) => setCompany(event.target.value)} placeholder="Company name" aria-label="Company" required /></label>
        <label><span>Keywords <em>optional</em></span><input value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="广告、获客、partnership…" aria-label="Keywords" /></label>
        <label><span>Time range</span><select value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="Time range"><option value={1}>Last 24 hours</option><option value={3}>Last 3 days</option><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option></select></label>
        <button type="submit" disabled={isLoading}>{isLoading ? "Judging…" : "Run scan"}<span aria-hidden="true">→</span></button>
      </form>

      {mode !== "rule" && <p className="config-note">LLM 模式需要服务端配置 <code>DEEPSEEK_API_KEY</code>。Key 不会发送到浏览器或写入日志。</p>}
      {error && <p className="error-banner" role="alert">{error}</p>}

      {mode === "rule" && <RuleResults key={ruleResult.scanned_at} result={ruleResult} isLoading={isLoading} />}
      {mode === "pure_llm" && pureLLMResult && <PureLLMResults key={pureLLMResult.scanned_at} result={pureLLMResult} isLoading={isLoading} />}
      {mode === "pure_llm" && !pureLLMResult && !isLoading && <div className="empty-card llm-empty">配置服务端 Key 后运行 Pure LLM Mock Scan，或在下方测试单条公开新闻。</div>}
      {mode === "llm_workflow" && llmResult && <LLMResults key={llmResult.scanned_at} result={llmResult} isLoading={isLoading} />}
      {mode === "llm_workflow" && !llmResult && !isLoading && <div className="empty-card llm-empty">配置服务端 Key 后运行 Mock Scan，或在下方测试单条公开新闻。</div>}
      {mode !== "rule" && <SingleArticleTester key={mode} mode={mode} />}
      <BatchEvaluation />

      <footer><span>{mode === "rule" ? "Rule V1.1 · 0–3 Reject · 4–5 Review · 6–10 Include" : mode === "pure_llm" ? "DeepSeek V4 Pro · Pure LLM v1 · One call" : "Relevance v2.1 · Evidence v1.2 · Impact v3.3 · Scope v1 · Daily v1.1"}</span><span>Advanced tools · Public news only</span></footer>
    </main>
  );
}
