import Link from "next/link";
import { SiteHeader } from "../components/site-header";
import { DEMO_RELEASE } from "../data/release";

function pct(value: number) { return `${(value * 100).toFixed(1)}%`; }

const primaryMetrics = [
  ["Core Precision", DEMO_RELEASE.evaluation.corePrecision, "Of signals sent to the daily, how many matched an Accept reference."],
  ["Core Recall", DEMO_RELEASE.evaluation.coreRecall, "Of frozen Accept references, how many entered the daily."],
  ["Core F1", DEMO_RELEASE.evaluation.coreF1, "Balance between daily precision and daily recall."],
] as const;

const diagnosticMetrics = [
  ["Capture Precision", DEMO_RELEASE.evaluation.capturePrecision],
  ["Capture Recall", DEMO_RELEASE.evaluation.captureRecall],
  ["Capture F1", DEMO_RELEASE.evaluation.captureF1],
  ["Exact 3-class Accuracy", DEMO_RELEASE.evaluation.exactAccuracy],
  ["Macro F1", DEMO_RELEASE.evaluation.macroF1],
] as const;

export default function EvaluationPage() {
  return (
    <main className="release-shell evaluation-page">
      <SiteHeader />
      <section className="evaluation-hero">
        <p className="release-kicker">Independent evaluation</p>
        <h1>Measured on a frozen holdout—not tuned to it.</h1>
        <p>当前公开指标来自 36 条英文一手来源新闻。Reference Labels 在推理前冻结，并通过输入泄漏检查；该集合未用于 Prompt 调参。</p>
      </section>

      <section className="metric-section">
        <div className="metric-heading"><div><p className="eyebrow">Product metrics</p><h2>Daily inclusion quality</h2></div><p>Core 口径把 Accept 视为正类；Watch 与 Reject 均不进入当前日报。</p></div>
        <div className="primary-metrics">
          {primaryMetrics.map(([label, value, detail]) => <article key={label}><span>{label}</span><strong>{pct(value)}</strong><p>{detail}</p></article>)}
        </div>
      </section>

      <section className="metric-section diagnostic-section">
        <div className="metric-heading"><div><p className="eyebrow">Diagnostic metrics</p><h2>Capture and boundary behavior</h2></div><p>Capture 把 Accept 与 Watch 都视为保留信号；Exact 口径严格区分三种状态。</p></div>
        <div className="diagnostic-metrics">
          {diagnosticMetrics.map(([label, value]) => <div key={label}><span>{label}</span><strong>{pct(value)}</strong></div>)}
        </div>
        <div className="boundary-note"><strong>Boundary note</strong><p>Watch precision is 30.0%, and Reject recall is 28.6%. Accept 判断明显强于 Watch / Reject 边界，因此当前版本定位为受控 Demo。</p></div>
      </section>

      <section className="protocol-section">
        <div><p className="eyebrow">Evaluation protocol</p><h2>Two datasets, two jobs.</h2></div>
        <div className="protocol-grid">
          <article><span>Development / Regression Set</span><strong>40 articles</strong><ul><li>Prompt iteration</li><li>FP / FN error analysis</li><li>Workflow architecture checks</li></ul></article>
          <article><span>Independent Holdout</span><strong>36 articles</strong><ul><li>Business Rubric Reference Labels frozen before inference</li><li>Reference checksum and five-field leakage check</li><li>No holdout tuning or selective rerun</li></ul></article>
        </div>
        <div className="checksum-block"><span>Frozen reference checksum</span><code>680618a012effa224f1b8bf86d0fec412ac8ecb55a2344385e40df2900d5af62</code></div>
      </section>

      <section className="limitations-section">
        <div><p className="eyebrow">Limitations</p><h2>What these numbers do—and do not—show.</h2></div>
        <ul>
          <li>Holdout size is limited to 36 articles.</li>
          <li>Independent metrics currently reflect English primary-source news.</li>
          <li>Chinese-media production generalization has not yet been independently validated.</li>
          <li>Watch / Reject boundary remains weaker than Accept.</li>
          <li>This is a controlled demo, not an unattended production system.</li>
        </ul>
      </section>

      <section className="evaluation-cta"><div><p className="eyebrow">Try the system</p><h2>Run the frozen workflow on your own public article.</h2></div><Link className="primary-cta" href="/#demo">Try Demo <span>→</span></Link></section>
      <footer className="release-footer"><span>{DEMO_RELEASE.version}</span><span>Business Rubric Reference Labels · not Mentor Gold Labels</span></footer>
    </main>
  );
}
