import type { ScanRequest } from "../domain/scan";
import type { NewsProvider, RawArticle } from "./news-provider";

interface MockStory {
  title: (company: string) => string;
  source: string;
  daysAgo: number;
  text: (company: string) => string;
}

const stories: MockStory[] = [
  {
    title: (company) => `${company}启动新一轮品牌与商家增长计划`,
    source: "商业观察报",
    daysAgo: 0,
    text: (company) => `${company}宣布未来一年投入10亿元，在全国范围推进品牌推广、广告投放和商家获客计划。首批活动将在重点消费城市落地，并向参与商家开放联合营销资源。`,
  },
  {
    title: (company) => `${company}与连锁零售集团深化广告合作`,
    source: "营销商业评论",
    daysAgo: 1,
    text: (company) => `${company}与一家全国连锁零售集团扩大广告合作，双方将在门店和线上渠道全面上线品牌营销方案。合作也将带来新的广告收入，但具体预算规模尚未披露。`,
  },
  {
    title: (company) => `${company}在华东完善次日达履约网络`,
    source: "供应链动态",
    daysAgo: 1,
    text: (company) => `${company}在华东多地启用两个新的仓配中心，并招聘一线运营人员。公司称这项调整主要用于缩短配送时间、提高订单处理效率，暂未公布相关市场推广安排。`,
  },
  {
    title: (company) => `${company}在一座城市测试学生会员计划`,
    source: "零售产品周刊",
    daysAgo: 2,
    text: (company) => `${company}开始在杭州小范围试点学生会员服务，邀请部分用户体验积分和推荐奖励。团队将观察活跃与留存，再决定是否扩大激励计划。`,
  },
  {
    title: (company) => `${company}调整商家后台导航栏`,
    source: "产品更新简报",
    daysAgo: 0,
    text: (company) => `${company}更新了商家后台导航栏，调整了两个菜单的位置，并修复了帮助页面的显示问题。此次改版不涉及收费政策或经营规则。`,
  },
  {
    title: (company) => `${company}回应市场传闻`,
    source: "城市财经讯",
    daysAgo: 1,
    text: (company) => `${company}回应市场传闻时表示，目前没有增加广告预算的计划，也不会新增市场推广投入。近期经营安排保持不变。`,
  },
  {
    title: (company) => `${company}将在上海投放无人配送车`,
    source: "智能交通前沿",
    daysAgo: 1,
    text: (company) => `${company}计划在上海投放1000辆无人配送车，用于园区和社区的末端配送。车辆将在完成道路测试后分批运行。`,
  },
  {
    title: (company) => `${company}仓储系统正式投入使用`,
    source: "企业技术快讯",
    daysAgo: 2,
    text: (company) => `${company}的新仓储管理系统已正式投入使用，仓库员工可以通过新版界面查看货位。该系统此前进行了数月内部测试。`,
  },
  {
    title: (company) => `${company} commits $48M to a merchant acquisition program`,
    source: "Commerce Daily",
    daysAgo: 0,
    text: (company) => `${company} announced a new $48 million merchant acquisition program across three priority markets. The company will fund onboarding credits, co-marketing campaigns, paid media and a 120-person regional sales team. Management said the program targets merchant growth and higher transaction volume over the next year.`,
  },
  {
    title: (company) => `${company} publishes its routine weekly seller tips`,
    source: "Seller Community Blog",
    daysAgo: 2,
    text: (company) => `${company} published its regular weekly collection of seller tips. The post repeats existing guidance about product photography and customer replies and contains no new program, budget or commercial commitment.`,
  },
];

function publishedAt(daysAgo: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  date.setUTCHours(9, 0, 0, 0);
  return date.toISOString();
}

export class MockProvider implements NewsProvider {
  readonly name = "MockProvider";

  async search(request: ScanRequest): Promise<RawArticle[]> {
    return stories
      .filter((story) => story.daysAgo < request.days)
      .map((story, index) => ({
        externalId: `mock-${index}-${story.daysAgo}`,
        headline: story.title(request.company),
        link: `https://example.com/public-news/mock-${index}`,
        publisher: story.source,
        publishedAt: publishedAt(story.daysAgo),
        body: story.text(request.company),
      }));
  }
}
