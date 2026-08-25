import Link from "next/link";
import { SingleArticleTester } from "./components/single-article-tester";
import { SiteHeader } from "./components/site-header";

const workflowStages = [
  ["01", "Relevance", "是否属于商业情报范围"],
  ["02", "Evidence", "是否存在真实已发生事件"],
  ["03", "Impact Mechanism", "事件如何改变商业机制"],
  ["04", "Commercial Scope", "与商业化团队的距离"],
  ["05", "Daily Worthiness", "是否值得占据日报位置"],
] as const;

export default function Home() {
  return (
    <main className="release-shell">
      <SiteHeader />
      <section className="release-hero">
        <div className="hero-copy">
          <p className="release-kicker">Evidence-grounded multi-stage news triage</p>
          <h1>Turn industry news into business signals.</h1>
          <p className="hero-cn">基于多阶段 LLM Workflow 的商业情报日报筛选助手</p>
          <p className="hero-description">通过五个独立判断阶段，将公开行业新闻自动筛选为进入日报、暂不进入和过滤三类商业信号。</p>
          <div className="hero-actions">
            <a className="primary-cta" href="#demo">Try Demo <span>→</span></a>
            <Link className="secondary-cta" href="/evaluation">View Evaluation</Link>
          </div>
        </div>
        <aside className="decision-preview" aria-label="Decision states">
          <p>Daily output</p>
          <div className="preview-row include"><span>Accept</span><strong>Include in Daily</strong></div>
          <div className="preview-row hold"><span>Watch</span><strong>Hold</strong></div>
          <div className="preview-row filtered"><span>Reject</span><strong>Filtered</strong></div>
          <small>Only Accept signals enter the current daily brief.</small>
        </aside>
      </section>

      <section className="workflow-section" id="how-it-works">
        <div className="section-intro"><p className="eyebrow">How it works</p><h2>One article. Five focused decisions.</h2><p>每一层只回答一个边界清晰的问题，最终由 Daily Worthiness 输出日报决策。</p></div>
        <div className="workflow-rail">
          {workflowStages.map(([number, name, description]) => (
            <article className="workflow-stage" key={name}>
              <span>{number}</span><h3>{name}</h3><p>{description}</p>
            </article>
          ))}
        </div>
        <div className="workflow-outcome" aria-label="Workflow outcomes"><span>News Article</span><b>→</b><strong>Include / Hold / Filter</strong></div>
      </section>

      <section className="demo-section" id="demo">
        <div className="section-intro"><p className="eyebrow">Live workflow demo</p><h2>Analyze one public news article.</h2><p>输入公司、标题、公开新闻正文和来源，直接运行冻结的五阶段 Workflow。</p></div>
        <SingleArticleTester mode="llm_workflow" demo />
      </section>

      <section className="evaluation-strip">
        <div><p className="eyebrow">Independent holdout</p><h2>Evaluated before release.</h2></div>
        <div className="metric-compact"><strong>90.0%</strong><span>Core Precision</span></div>
        <div className="metric-compact"><strong>72.0%</strong><span>Core Recall</span></div>
        <div className="metric-compact"><strong>80.0%</strong><span>Core F1</span></div>
        <Link href="/evaluation">Read the protocol →</Link>
      </section>

      <footer className="release-footer"><span>Demo Release v1</span><span>Public news only · Chinese & English input</span></footer>
    </main>
  );
}
