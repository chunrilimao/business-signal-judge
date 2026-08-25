import type { ScanMode, ScanRequest } from "../../domain/scan";
import { runMarketScan } from "../../services/scan-service";
import { llmErrorResponse } from "../../services/llm/api-error";
import { runLLMMarketScan } from "../../services/llm/llm-scan-service";
import { runPureLLMMarketScan } from "../../services/llm/pure-llm-scan-service";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { company?: unknown; keywords?: unknown; days?: unknown; mode?: unknown };
    if (typeof body.company !== "string" || body.company.trim().length < 2) {
      return Response.json({ error: "Company must contain at least 2 characters." }, { status: 400 });
    }
    const days = Number(body.days ?? 3);
    if (!Number.isFinite(days) || days < 1 || days > 30) {
      return Response.json({ error: "Time range must be between 1 and 30 days." }, { status: 400 });
    }
    const requestedMode = body.mode === "llm" ? "llm_workflow" : body.mode;
    const mode = (requestedMode ?? "rule") as ScanMode;
    if (mode !== "rule" && mode !== "pure_llm" && mode !== "llm_workflow") {
      return Response.json({ error: "Mode must be rule, pure_llm, or llm_workflow." }, { status: 400 });
    }
    const scanRequest: ScanRequest = { company: body.company, keywords: typeof body.keywords === "string" ? body.keywords : "", days, mode };
    const result = mode === "pure_llm"
      ? await runPureLLMMarketScan(scanRequest)
      : mode === "llm_workflow"
        ? await runLLMMarketScan(scanRequest)
        : await runMarketScan(scanRequest);
    return Response.json(result);
  } catch (error) {
    return llmErrorResponse(error);
  }
}
