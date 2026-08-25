export type ArticleLanguage = "zh" | "en" | "mixed";

const HAN_CHARACTER = /[\u3400-\u4dbf\u4e00-\u9fff]/gu;
const LATIN_CHARACTER = /[a-z]/giu;

export function detectArticleLanguage(text: string): ArticleLanguage {
  const hanCount = text.match(HAN_CHARACTER)?.length ?? 0;
  const latinCount = text.match(LATIN_CHARACTER)?.length ?? 0;

  if (hanCount === 0) return "en";
  if (latinCount < 4) return "zh";

  const hanRatio = hanCount / (hanCount + latinCount);
  if (hanCount >= 4 && latinCount >= 4 && hanRatio >= 0.2 && hanRatio <= 0.8) {
    return "mixed";
  }
  return hanRatio > 0.8 ? "zh" : "en";
}
