# Business Signal Judge

**Evidence-Grounded Multi-stage News Triage for Business Intelligence**

Business Signal Judge 是一个基于多阶段 LLM Workflow 的商业情报日报筛选助手。它读取公开新闻事实，将每条候选新闻判断为自动进入日报、暂不进入或自动过滤。

> Demo Release v1 · Supports both Chinese and English news inputs.

## Problem

- 行业新闻量大，真正值得进入商业化战略日报的信号占比低；
- 判断标准依赖分析人员经验，难以稳定复用；
- 单纯关键词筛选无法验证事实证据，也无法解释商业影响链。

## Solution

系统把复杂判断拆成五个边界清晰的阶段：

1. **Relevance v2.1** — 是否属于商业情报范围；
2. **Evidence v1.2** — 是否存在真实、已发生的事件；
3. **Impact Mechanism v3.3** — 事件如何改变业务条件与商业机制；
4. **Commercial Scope v1** — 与商业化团队关注范围的距离；
5. **Daily Worthiness v1.1** — 是否值得占据当日日报位置。

## Decision States

| Internal state | Product label | Behavior |
|---|---|---|
| `accept` | **Include in Daily** | 自动进入当日日报 |
| `watch` | **Hold** | 边界商业信号，当前不进入日报；保留用于后续模型迭代 |
| `reject` | **Filtered** | 自动过滤 |

Watch 不是人工每日审核队列。最终日报只展示 Accept。

## Architecture

```mermaid
flowchart LR
    A[Public News Article] --> B[Relevance v2.1]
    B -->|in scope| C[Evidence v1.2]
    B -->|out of scope| R[Filtered]
    C -->|observed evidence| D[Impact Mechanism v3.3]
    C -->|no evidence| R
    D --> E[Commercial Scope v1]
    E --> F[Daily Worthiness v1.1]
    F --> I[Include in Daily]
    F --> H[Hold]
    F --> R
```

每个阶段使用结构化 JSON 输出和严格 Schema 校验。任何 API、JSON 或 Schema 错误都不会默认判定为 Accept。

## Evaluation

Development / Regression Set 包含 40 条新闻，用于 Prompt 迭代、FP/FN Error Analysis 和 Workflow 架构调整。

Independent Holdout 包含 36 条英文一手来源新闻。Business Rubric Reference Labels 在推理前冻结，通过五字段输入泄漏检查，且不用于 Prompt 调参。

| Product core metric | Result |
|---|---:|
| Core Precision | **90.0%** |
| Core Recall | **72.0%** |
| Core F1 | **80.0%** |

| Diagnostic metric | Result |
|---|---:|
| Capture Precision | 83.3% |
| Capture Recall | 86.2% |
| Capture F1 | 84.7% |
| Exact 3-class Accuracy | 63.9% |
| Macro F1 | 51.2% |

这里的 90.0% 是 **Core Precision**，不是 Accuracy。

## Evaluation Protocol

- Reference Labels 在任何 Holdout inference 之前冻结；
- Reference checksum：`680618a012effa224f1b8bf86d0fec412ac8ecb55a2344385e40df2900d5af62`；
- 模型输入仅包含 `id/company/title/raw_text/source`；
- 标签、理由、置信度、审核状态和 domain-shift 信息不进入模型；
- Holdout 结果不用于重新标注、Prompt 调整或选择性重跑。

Reference Labels 应称为 **Business Rubric Reference Labels**，不是 Mentor Gold Labels。

## Run Locally

要求 Node.js 22.13 或更高版本。

```bash
cp .env.example .env.local
pnpm install
pnpm dev
```

打开终端输出的本地地址。LLM Demo 需要服务端配置 `DEEPSEEK_API_KEY`；未配置时 Advanced 页面中的 Rule Baseline 仍可运行。

验证命令：

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## Environment Variables

```dotenv
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=
DEEPSEEK_MODEL=
```

留空的 Base URL 与 Model 使用源码中的冻结默认值。将真实 Key 只写入本地 `.env.local`；Key 仅由服务端 `DeepSeekClient` 读取，不进入浏览器 bundle、React props、API 响应或日志。

## Demo Experience

- `/`：产品首页、五阶段解释、8 个仅用于预填的 Example Articles、单条真实 Workflow；
- `/evaluation`：独立 Holdout 指标、协议、数据边界与限制；
- `/advanced`：Rule Baseline、Pure LLM control、Mock Scan、Batch Evaluation 与技术 metadata。

Example Articles 只预填 `company/title/raw_text/source`。点击 Analyze Signal 后仍会真实运行冻结 Workflow；代码中没有预置模型答案、按案例 ID 特判或隐藏结果。

## Single Article API

单条入口 `POST /api/llm/judge` 接受：

```json
{
  "company": "示例平台",
  "title": "新闻标题",
  "article_text": "公开新闻正文",
  "source": "可选来源"
}
```

接口只将上述公开新闻字段传给冻结 Workflow，不发送 Rule 分数、Reference Label 或其他模式输出。

## Batch prediction

`POST /api/llm/batch` 接受：

```json
{
  "mode": "pure_llm",
  "articles": [
    {
      "id": "CN26-001",
      "company": "示例平台",
      "title": "新闻标题",
      "raw_text": "公开新闻事实文本",
      "source": "公开来源"
    }
  ]
}
```

`mode` 也可以是 `llm_workflow`。Article 只允许上述五个字段；Reference Label、人工判断和 Rule 输出会被逐条拒绝。Batch 默认最多同时处理 2 条，一条失败不会终止其他条目，最多接受 100 条输入。

响应结构为：

```json
{
  "mode": "pure_llm",
  "results": [
    {
      "id": "CN26-001",
      "decision": "accept",
      "reason": "...",
      "impact": "...",
      "mode": "pure_llm",
      "provider": "deepseek",
      "model": "deepseek-v4-pro",
      "prompt_version": "v1",
      "prompt_tokens": 0,
      "completion_tokens": 0,
      "total_tokens": 0
    }
  ],
  "summary": {
    "total_articles": 1,
    "successful": 1,
    "failed": 0,
    "total_api_calls": 1,
    "prompt_tokens": 0,
    "completion_tokens": 0,
    "total_tokens": 0
  }
}
```

Workflow 结果另外包含各阶段是否调用、Evidence/Impact 状态、Commercial Scope 与 Daily Priority。重试产生的真实 HTTP 调用也计入 `total_api_calls`。

## 结构化输出与安全失败

DeepSeek 请求显式启用 Thinking Mode 和高推理强度，同时保留官方 JSON Output 参数：

```json
{
  "thinking": { "type": "enabled" },
  "reasoning_effort": "high",
  "response_format": { "type": "json_object" }
}
```

返回值仍会经过本地严格 Schema 校验。缺字段、额外字段、错误类型、空理由、无效机制字段矛盾、空 content、非法 JSON 或截断 JSON 都会返回明确错误，绝不会默认 accept。API 返回的 token usage 会汇总到本地 Debug metadata；`reasoning_content` 不会读取、保存或展示。

可重试错误（429、500、503、网络错误、超时、空输出）使用有限指数退避，默认最多重试 2 次；认证、余额、参数、JSON 与 Schema 错误不重试。API 响应只包含安全错误码、提示和 `retryable`，不包含 Key 或上游响应正文。

## Examples

### Include in Daily

> 平台宣布投入资源，在全国推进品牌推广、广告投放和商家获客计划。

### Hold

> 平台在一座城市小范围试点学生会员服务，并将观察活跃与留存。

### Filtered

> 平台调整商家后台两个菜单的位置，不涉及收费政策或经营规则。

以上是 Reference interpretation 示例，不是 hardcoded 模型输出。

## Tech Stack

- React 19 + TypeScript
- vinext / Vite 8
- Cloudflare Workers-compatible server output
- DeepSeek Chat Completions JSON Output
- Runtime JSON Schema validation
- Node.js test runner with TypeScript mock clients
- ESLint

## Project Structure

```text
app/
  api/
    scan/route.ts                    Rule / LLM Mock Scan API
    llm/judge/route.ts               单条公开新闻判断 API
    llm/batch/route.ts               Pure / Workflow 批量预测 API
  components/
    site-header.tsx                  Demo 导航
    market-scan-app.tsx              Advanced 模式切换与共享搜索区
    rule-results.tsx                 V1.1 Rule 结果
    llm-results.tsx                  完整五阶段结果链与折叠 metadata
    pure-llm-results.tsx             Pure LLM 结果与 metadata
    single-article-tester.tsx        单条测试表单
  domain/
    llm.ts                           Judge 与 Workflow contracts
    scan.ts                          Rule / LLM API discriminated union
  services/
    relevance/                       V1.1 Rule Baseline（保持独立）
    llm/
      deepseek-client.ts             服务端请求、超时、retry 与错误映射
      relevance-judge.ts             Relevance Prompt v2.1 与解析
      evidence-judge.ts              Evidence Prompt v1.2 与解析
      impact-judge.ts                Impact Prompt v3.3 与解析
      scope-gate.ts                  Commercial Scope Prompt v1 与解析
      daily-worthiness.ts            Daily Worthiness Prompt v1.1 与解析
      pure-llm.ts                    独立 Pure LLM Prompt v1 与单次调用
      schemas.ts                     JSON Schema 描述与运行时校验
      llm-workflow.ts                冻结五阶段 Workflow 编排
      llm-scan-service.ts            Mock candidates 批量运行 Workflow
      pure-llm-scan-service.ts       Mock candidates 运行 Pure LLM
      batch-evaluation.ts            限并发、逐条隔离的批量预测
      api-error.ts                   安全 API 错误响应
tests/
  deepseek-client.test.ts            Mock API、JSON 与 retry 测试
  llm-workflow.test.ts               五阶段流程与信息隔离测试
```

## Deployment

项目保留现有 `.openai/hosting.json` 与 Cloudflare Workers-compatible build，适合通过当前 Sites/Cloudflare 路径部署。部署时应在托管平台设置服务端 Secret `DEEPSEEK_API_KEY`；不要通过浏览器环境变量暴露 Key。

Demo URL：`TBD`

## Limitations

- Independent Holdout 仅 36 条，规模有限；
- 当前独立指标反映英文一手来源新闻；
- 中文媒体生产场景尚未完成大规模独立验证；
- Watch / Reject 边界弱于 Accept；
- 当前版本是 controlled demo，不是 unattended production system；
- 当前新闻检索仍为 MockProvider；真实搜索、抓取、去重和 freshness ranking 尚未接入。

## Roadmap

- Chinese-media bridge / holdout evaluation
- URL article body retrieval
- Event deduplication
- Freshness ranking
- Automated daily brief generation
- RAG / domain context
- Reduction of Watch ambiguity

## License

[MIT](LICENSE)
