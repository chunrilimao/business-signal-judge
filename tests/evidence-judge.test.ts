import assert from "node:assert/strict";
import test from "node:test";
import type { BusinessEvidenceType, EvidenceLevel, LLMArticleInput } from "../app/domain/llm";
import type { JSONCompletionRequest, StructuredJSONClient } from "../app/services/llm/deepseek-client";
import { EVIDENCE_PROMPT_VERSION, EVIDENCE_SYSTEM_PROMPT, runEvidenceJudge } from "../app/services/llm/evidence-judge";

interface RegressionCase {
  id: string;
  title: string;
  rawText: string;
  expected: boolean;
  level: EvidenceLevel;
  types: BusinessEvidenceType[];
  evidenceText: string;
}

const regressionCases: RegressionCase[] = [
  { id: "A-01", title: "平台广告收入同比增长", rawText: "平台披露本季度广告收入同比增长30%，达到25亿元。", expected: true, level: "A", types: ["business_result"], evidenceText: "本季度广告收入同比增长30%，达到25亿元" },
  { id: "A-02", title: "平台交易额增长", rawText: "平台披露季度GMV同比增长18%，订单量同步增长12%。", expected: true, level: "A", types: ["business_result"], evidenceText: "季度GMV同比增长18%，订单量增长12%" },
  { id: "A-03", title: "平台日活用户增长", rawText: "平台平均日活跃用户达到1.15亿，同比增长8%。", expected: true, level: "A", types: ["business_result"], evidenceText: "平均日活跃用户达到1.15亿，同比增长8%" },
  { id: "A-04", title: "平台市场份额提升", rawText: "行业报告显示平台市场份额由18%提升至23%。", expected: true, level: "A", types: ["business_result"], evidenceText: "平台市场份额由18%提升至23%" },
  { id: "A-05", title: "活动商家数量增长", rawText: "活动数据显示参加活动的新商家数量同比增长62%。", expected: true, level: "A", types: ["business_result"], evidenceText: "参加活动的新商家数量同比增长62%" },
  { id: "B-01", title: "平台上线AI广告素材工具", rawText: "平台已上线AI广告素材工具，广告主可以生成素材并直接创建投放计划。", expected: true, level: "B", types: ["commercial_product"], evidenceText: "AI广告素材工具已上线，广告主可生成素材并创建投放计划" },
  { id: "B-02", title: "平台推出商家营销工具", rawText: "平台正式向商家开放营销工具，支持优惠券配置和活动效果查看。", expected: true, level: "B", types: ["commercial_product"], evidenceText: "平台已向商家开放营销工具" },
  { id: "B-03", title: "平台上线AI购物入口", rawText: "平台已在首页上线AI购物入口，用户可完成商品筛选、对比和下单。", expected: true, level: "B", types: ["platform_change"], evidenceText: "首页已上线AI购物入口，用户可完成筛选、对比和下单" },
  { id: "B-04", title: "平台打通新交易链路", rawText: "平台已打通智能助手与小程序支付，用户可以由智能助手发起并完成交易。", expected: true, level: "B", types: ["platform_change"], evidenceText: "智能助手与小程序支付已经打通并可完成交易" },
  { id: "B-05", title: "平台调整商家收费模式", rawText: "平台已将商家服务费从固定年费调整为按交易额收取，并于本月实施。", expected: true, level: "B", types: ["business_rule"], evidenceText: "商家服务费已调整为按交易额收取并实施" },
  { id: "B-06", title: "平台修改促销补贴规则", rawText: "平台已修改大促补贴规则，商家可按实际成交额获得分档补贴。", expected: true, level: "B", types: ["business_rule"], evidenceText: "大促补贴规则已修改，商家按成交额获得分档补贴" },
  { id: "B-07", title: "平台调整创作者分成", rawText: "平台已提高签约创作者的内容分成比例，并开放品牌合作权限。", expected: true, level: "B", types: ["ecosystem_change", "business_rule"], evidenceText: "签约创作者分成比例已提高，并开放品牌合作权限" },
  { id: "B-08", title: "平台开放企业客户生态", rawText: "平台已向企业客户开放应用市场，合作伙伴可以上架并收费销售服务。", expected: true, level: "B", types: ["ecosystem_change", "platform_change"], evidenceText: "企业应用市场已开放，合作伙伴可上架并收费销售服务" },
  { id: "B-09", title: "平台开放赛事品牌合作", rawText: "平台获得赛事内容权益，并已面向广告主开放直播冠名和品牌合作资源。", expected: true, level: "B", types: ["ecosystem_change", "commercial_product"], evidenceText: "已面向广告主开放直播冠名和品牌合作资源" },
  { id: "B-10", title: "公司调整市场扩张资源", rawText: "公司已将年度业务资源转向三个新市场，并组建当地销售和渠道团队。", expected: true, level: "B", types: ["resource_allocation"], evidenceText: "业务资源已转向三个新市场并组建销售和渠道团队" },
  { id: "B-11", title: "平台上线商家补贴计划", rawText: "平台已投入专项资源上线商家增长计划，提供流量扶持和成交补贴。", expected: true, level: "B", types: ["resource_allocation", "business_rule"], evidenceText: "已上线商家增长计划并提供流量扶持和成交补贴" },
  { id: "C-01", title: "公司发布新一代基础模型", rawText: "公司发布新一代基础模型，推理和代码生成性能获得提升。", expected: true, level: "C", types: ["observed_event"], evidenceText: "公司发布新一代基础模型" },
  { id: "C-02", title: "平台升级推荐算法", rawText: "平台已完成推荐算法升级，离线测试准确率获得改善。", expected: true, level: "C", types: ["observed_event"], evidenceText: "平台已完成推荐算法升级" },
  { id: "C-03", title: "公司已经增加AI资本开支", rawText: "公司本季度AI相关资本开支增加，主要用于算力和基础设施。", expected: true, level: "C", types: ["resource_allocation"], evidenceText: "本季度AI相关资本开支增加" },
  { id: "C-04", title: "两家公司签署战略合作", rawText: "两家公司已经签署战略合作协议，具体商业落地尚未公布。", expected: true, level: "C", types: ["observed_event"], evidenceText: "两家公司已经签署战略合作协议" },
  { id: "C-05", title: "监管部门约谈平台", rawText: "监管部门已约谈五家平台并提出促销规则整改要求。", expected: true, level: "C", types: ["observed_event"], evidenceText: "监管部门已约谈五家平台并提出整改要求" },
  { id: "C-06", title: "基础设施业务推进IPO", rawText: "公司旗下基础设施业务已向交易所递交上市申请。", expected: true, level: "C", types: ["resource_allocation"], evidenceText: "基础设施业务已向交易所递交上市申请" },
  { id: "N-01", title: "公司公布AI战略愿景", rawText: "管理层表示公司未来将重视AI，并希望AI长期提升竞争力。", expected: false, level: "N", types: [], evidenceText: "" },
  { id: "N-02", title: "公司计划加大AI研发投入", rawText: "公司表示未来将增加AI研发和算力投入，以探索长期商业价值。", expected: false, level: "N", types: [], evidenceText: "" },
  { id: "N-03", title: "分析师预测用户增长", rawText: "分析师预计该平台明年用户可能增长，并有望增强商业化能力。", expected: false, level: "N", types: [], evidenceText: "" },
];

class EvidenceMockClient implements StructuredJSONClient {
  readonly provider = "deepseek" as const;
  readonly model = "deepseek-v4-pro-test";
  readonly thinking = true as const;
  readonly reasoningEffort = "high" as const;
  readonly temperature = 0.1 as const;
  readonly requests: JSONCompletionRequest[] = [];

  constructor(private readonly output: unknown) {}

  async completeJSON(request: JSONCompletionRequest) {
    this.requests.push(request);
    request.validate?.(this.output);
    return { data: this.output, usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }, model: this.model, apiCalls: 1, finishReason: "stop" };
  }
}

for (const item of regressionCases) {
  test(`Evidence v1.2 regression ${item.id}: level ${item.level}`, async () => {
    const article: LLMArticleInput = { id: item.id, company: "示例公司", title: item.title, raw_text: item.rawText, source: "公开媒体" };
    const output = {
      has_business_evidence: item.expected,
      evidence_level: item.level,
      evidence_type: item.types,
      evidence_text: item.evidenceText,
      reason: item.expected ? "正文包含已经发生的真实事件。" : "当前新闻只有未来计划或预测，没有已经发生的新变化。",
    };
    const client = new EvidenceMockClient(output);
    const execution = await runEvidenceJudge(article, client);

    assert.equal(execution.judgment.has_business_evidence, item.expected);
    assert.equal(execution.judgment.evidence_level, item.level);
    assert.deepEqual(execution.judgment.evidence_type, item.types);
    assert.equal(client.requests.length, 1);
    assert.equal(client.requests[0].maxTokens, 4096);
    const payload = JSON.parse(client.requests[0].userPrompt.slice(client.requests[0].userPrompt.indexOf("{"))) as Record<string, unknown>;
    assert.deepEqual(payload, { company: article.company, title: article.title, raw_text: article.raw_text, source: article.source });
  });
}

test("Evidence v1.2 separates observed events from unrealized commercial value", () => {
  assert.equal(EVIDENCE_PROMPT_VERSION, "v1.2");
  assert.match(EVIDENCE_SYSTEM_PROMPT, /事件是否真实发生.*商业价值是否已经兑现/);
  assert.match(EVIDENCE_SYSTEM_PROMPT, /AI广告工具已上线/);
  assert.match(EVIDENCE_SYSTEM_PROMPT, /AI购物入口/);
  assert.match(EVIDENCE_SYSTEM_PROMPT, /平台已调整创作者分成/);
  assert.match(EVIDENCE_SYSTEM_PROMPT, /Level C：has_business_evidence=true/);
  assert.match(EVIDENCE_SYSTEM_PROMPT, /Level N：has_business_evidence=false/);
  assert.match(EVIDENCE_SYSTEM_PROMPT, /已投入100亿元建设AI基础设施.*是 C/);
  assert.match(EVIDENCE_SYSTEM_PROMPT, /计划未来三年投入100亿元AI.*是 N/);
});

test("Level C passes an observed event to downstream analysis", async () => {
  const client = new EvidenceMockClient({ has_business_evidence: true, evidence_level: "C", evidence_type: ["observed_event"], evidence_text: "公司已经发布AI模型", reason: "发布事件已经发生，但商业证据较弱。" });
  const article: LLMArticleInput = { id: "valid-c", company: "示例公司", title: "公司发布AI模型", raw_text: "公司已经发布AI模型，商业应用尚未公布。", source: "公开媒体" };
  const result = await runEvidenceJudge(article, client);
  assert.equal(result.judgment.has_business_evidence, true);
  assert.equal(result.judgment.evidence_level, "C");
});

test("Level N is the only no-evidence level", async () => {
  const client = new EvidenceMockClient({ has_business_evidence: false, evidence_level: "N", evidence_type: [], evidence_text: "", reason: "只有未来计划。" });
  const article: LLMArticleInput = { id: "valid-n", company: "示例公司", title: "公司计划发布AI模型", raw_text: "公司计划明年发布AI模型。", source: "公开媒体" };
  const result = await runEvidenceJudge(article, client);
  assert.equal(result.judgment.has_business_evidence, false);
  assert.equal(result.judgment.evidence_level, "N");
});

test("Level N cannot pass as business evidence", async () => {
  const client = new EvidenceMockClient({ has_business_evidence: true, evidence_level: "N", evidence_type: ["observed_event"], evidence_text: "计划未来发布", reason: "只有计划。" });
  const article: LLMArticleInput = { id: "invalid-n", company: "示例公司", title: "公司计划发布AI模型", raw_text: "公司计划明年发布AI模型。", source: "公开媒体" };
  await assert.rejects(() => runEvidenceJudge(article, client), /INVALID_EVIDENCE_ACCEPT_SCHEMA/);
});

test("Level C cannot be returned as no evidence", async () => {
  const client = new EvidenceMockClient({ has_business_evidence: false, evidence_level: "C", evidence_type: [], evidence_text: "", reason: "错误的否决。" });
  const article: LLMArticleInput = { id: "invalid-c", company: "示例公司", title: "公司发布AI模型", raw_text: "公司已经发布AI模型。", source: "公开媒体" };
  await assert.rejects(() => runEvidenceJudge(article, client), /INVALID_EVIDENCE_REJECT_SCHEMA/);
});

test("Level A, B or C requires typed evidence text", async () => {
  const client = new EvidenceMockClient({ has_business_evidence: true, evidence_level: "B", evidence_type: [], evidence_text: "", reason: "存在变化。" });
  const article: LLMArticleInput = { id: "invalid-b", company: "示例公司", title: "平台上线商业工具", raw_text: "平台宣布上线一项面向商家的商业工具。", source: "公开媒体" };
  await assert.rejects(() => runEvidenceJudge(article, client), /INVALID_EVIDENCE_ACCEPT_SCHEMA/);
});
