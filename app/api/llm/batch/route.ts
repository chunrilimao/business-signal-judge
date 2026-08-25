import type { BatchMode } from "../../../domain/batch";
import { runBatchEvaluation } from "../../../services/llm/batch-evaluation";

const MAX_BATCH_SIZE = 100;

export async function POST(request: Request) {
  try {
    const body = await request.json() as { mode?: unknown; articles?: unknown };
    const mode = body.mode as BatchMode;
    if (mode !== "pure_llm" && mode !== "llm_workflow") {
      return Response.json({ error: "mode must be pure_llm or llm_workflow." }, { status: 400 });
    }
    if (!Array.isArray(body.articles) || body.articles.length === 0) {
      return Response.json({ error: "articles must be a non-empty JSON array." }, { status: 400 });
    }
    if (body.articles.length > MAX_BATCH_SIZE) {
      return Response.json({ error: `articles cannot contain more than ${MAX_BATCH_SIZE} items.` }, { status: 400 });
    }
    return Response.json(await runBatchEvaluation(mode, body.articles));
  } catch {
    return Response.json({ error: "Invalid batch request JSON." }, { status: 400 });
  }
}
