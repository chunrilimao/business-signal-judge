export interface DemoCase {
  id: string;
  company: string;
  title: string;
  raw_text: string;
  source: string;
  reference_interpretation: string;
  category: "strong" | "boundary" | "filtered";
}

export const DEMO_CASES: readonly DemoCase[] = [
  {
    id: "example-brand-growth",
    company: "示例电商平台",
    title: "平台启动新一轮品牌与商家增长计划",
    raw_text: "示例电商平台宣布未来一年投入10亿元，在全国范围推进品牌推广、广告投放和商家获客计划。首批活动将在重点消费城市落地，并向参与商家开放联合营销资源。",
    source: "公开商业新闻示例",
    reference_interpretation: "强商业信号：已发生明确资源配置与品牌、商家增长动作。",
    category: "strong",
  },
  {
    id: "example-ad-partnership",
    company: "示例内容平台",
    title: "平台与全国连锁零售集团深化广告合作",
    raw_text: "示例内容平台与一家全国连锁零售集团扩大广告合作，双方将在门店和线上渠道上线品牌营销方案。合作预计带来新的广告收入，但具体预算规模尚未披露。",
    source: "公开商业新闻示例",
    reference_interpretation: "强商业信号：广告合作已经落地，并连接品牌营销与广告收入。",
    category: "strong",
  },
  {
    id: "example-merchant-program-en",
    company: "Example Commerce",
    title: "Example Commerce commits $48M to a merchant acquisition program",
    raw_text: "Example Commerce announced a new $48 million merchant acquisition program across three priority markets. The company will fund onboarding credits, co-marketing campaigns, paid media and a 120-person regional sales team.",
    source: "Public business news example",
    reference_interpretation: "Strong commercial signal: committed resources directly support merchant acquisition and paid media.",
    category: "strong",
  },
  {
    id: "example-membership-pilot",
    company: "示例出行平台",
    title: "平台在一座城市测试学生会员计划",
    raw_text: "示例出行平台开始在杭州小范围试点学生会员服务，邀请部分用户体验积分和推荐奖励。团队将观察活跃与留存，再决定是否扩大激励计划。",
    source: "公开产品新闻示例",
    reference_interpretation: "边界信号：试点已经发生，但规模和商业影响仍有限。",
    category: "boundary",
  },
  {
    id: "example-fulfilment-network",
    company: "示例零售平台",
    title: "平台在华东完善次日达履约网络",
    raw_text: "示例零售平台在华东多地启用两个新的仓配中心，并招聘一线运营人员。公司称这项调整主要用于缩短配送时间、提高订单处理效率，暂未公布相关市场推广安排。",
    source: "公开供应链新闻示例",
    reference_interpretation: "典型边界案例：存在业务投入，但与日报商业化范围的距离需要 Workflow 判断。",
    category: "boundary",
  },
  {
    id: "example-navigation-update",
    company: "示例商家平台",
    title: "平台调整商家后台导航栏",
    raw_text: "示例商家平台更新了商家后台导航栏，调整了两个菜单的位置，并修复帮助页面的显示问题。此次改版不涉及收费政策或经营规则。",
    source: "公开产品更新示例",
    reference_interpretation: "低价值更新：普通界面调整，没有新的商业机制。",
    category: "filtered",
  },
  {
    id: "example-no-budget",
    company: "示例互联网公司",
    title: "公司回应市场推广投入传闻",
    raw_text: "示例互联网公司回应市场传闻时表示，目前没有增加广告预算的计划，也不会新增市场推广投入。近期经营安排保持不变。",
    source: "公开公司回应示例",
    reference_interpretation: "否定性事实：文本出现预算词，但没有新增商业动作。",
    category: "filtered",
  },
  {
    id: "example-delivery-vehicles",
    company: "示例物流平台",
    title: "平台将在上海投放1000辆无人配送车",
    raw_text: "示例物流平台计划在上海投放1000辆无人配送车，用于园区和社区的末端配送。车辆将在完成道路测试后分批运行。",
    source: "公开交通新闻示例",
    reference_interpretation: "歧义测试：这里的“投放”指车辆部署，不等于广告投放。",
    category: "filtered",
  },
] as const;
