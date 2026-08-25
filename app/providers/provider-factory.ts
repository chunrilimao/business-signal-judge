import type { NewsProvider } from "./news-provider";
import { MockProvider } from "./mock-provider";

export function getNewsProvider(): NewsProvider {
  // NEWS_PROVIDER is reserved for a future real-search implementation.
  // Mock remains the safe, zero-configuration default.
  const provider = process.env.NEWS_PROVIDER?.toLowerCase() ?? "mock";
  if (provider !== "mock") {
    throw new Error(`Unsupported NEWS_PROVIDER: ${provider}. Use "mock" for V1.`);
  }
  return new MockProvider();
}
