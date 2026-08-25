import type { LLMArticleInput } from "../../../domain/llm";
import { llmErrorResponse } from "../../../services/llm/api-error";
import { runManualArticle, type ManualLLMMode } from "../../../services/llm/manual-article-service";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const mode = (body.mode ?? "llm_workflow") as ManualLLMMode;
    if (mode !== "pure_llm" && mode !== "llm_workflow") {
      return Response.json({ error: "mode must be pure_llm or llm_workflow." }, { status: 400 });
    }
    const company = text(body.company);
    const title = text(body.title);
    const rawText = text(body.article_text);
    const source = text(body.source);
    if (company.length < 2 || title.length < 2 || rawText.length < 10) {
      return Response.json({ error: "Company、title 和至少 10 个字符的 article_text 为必填项。" }, { status: 400 });
    }
    if (rawText.length > 30_000) {
      return Response.json({ error: "article_text 不能超过 30,000 个字符。" }, { status: 400 });
    }
    const article: LLMArticleInput = {
      id: `manual-${crypto.randomUUID()}`,
      company,
      title,
      raw_text: rawText,
      ...(source ? { source } : {}),
    };
    return Response.json(await runManualArticle(mode, article));
  } catch (error) {
    return llmErrorResponse(error);
  }
}
