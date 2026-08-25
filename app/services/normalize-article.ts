import type { CandidateArticle } from "../domain/article";
import type { RawArticle } from "../providers/news-provider";

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function normalizeArticle(raw: RawArticle, company: string): CandidateArticle {
  return {
    id: raw.externalId ?? `article-${stableHash(`${raw.link}|${raw.headline}`)}`,
    company: company.trim(),
    title: raw.headline.trim(),
    url: raw.link,
    source: raw.publisher.trim() || "Unknown source",
    published_at: new Date(raw.publishedAt).toISOString(),
    raw_text: raw.body.replace(/\s+/g, " ").trim(),
  };
}
