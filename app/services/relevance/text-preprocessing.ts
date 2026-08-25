import type { ArticleLanguage } from "./language-detection";

function removeEnglishNegations(text: string): string {
  return text.replace(/\b(?:does not|did not|do not|contains no|without|no new)\b[^.!?]*/giu, "");
}

function removeChineseNegations(text: string): string {
  return text.replace(
    /(?:没有计划|未计划|没有增加|未增加|未推出|未投入|尚未|暂未|并未|暂无|不再|不会|无意|否认|并非|不考虑|没有|未(?=增加|推出|投入|计划|上线|启动|发布|开展|进行|提供|新增|宣布|考虑|达到|实现|增长|公布|披露|说明|提及|安排)|无(?=计划|新增|广告|营销|投入|预算|意))[^，。；！？,.!?;]*/gu,
    "",
  );
}

function removeChineseAmbiguities(text: string): string {
  return text
    .replace(/投放[^，。；！？,.!?;]{0,14}(?:无人车|配送车|车辆|设备|机器人)/gu, "")
    .replace(/(?:正式)?投入使用/gu, "")
    .replace(/(?:手机|数据|网络)流量/gu, "");
}

export function prepareTextForSignalExtraction(text: string, language: ArticleLanguage): string {
  let prepared = text;
  if (language === "zh" || language === "mixed") {
    prepared = removeChineseNegations(prepared);
    prepared = removeChineseAmbiguities(prepared);
  }
  if (language === "en" || language === "mixed") {
    prepared = removeEnglishNegations(prepared);
  }
  return prepared;
}
