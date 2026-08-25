import type { ScanRequest } from "../domain/scan";

export interface RawArticle {
  externalId?: string;
  headline: string;
  link: string;
  publisher: string;
  publishedAt: string;
  body: string;
}

export interface NewsProvider {
  readonly name: string;
  search(request: ScanRequest): Promise<RawArticle[]>;
}
