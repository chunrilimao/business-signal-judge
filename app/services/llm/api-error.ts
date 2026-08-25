import { DeepSeekClientError } from "./deepseek-client";

export interface SafeLLMError {
  status: "error";
  error: {
    code: string;
    message: string;
    retryable: boolean;
    finish_reason?: string;
  };
}

function httpStatus(error: DeepSeekClientError): number {
  if (error.code === "CONFIG_MISSING") return 503;
  if (error.code === "AUTHENTICATION_FAILED") return 401;
  if (error.code === "INSUFFICIENT_BALANCE") return 402;
  if (error.code === "INVALID_REQUEST") return 422;
  if (error.code === "RATE_LIMITED") return 429;
  if (error.code === "TIMEOUT") return 504;
  return 502;
}

export function llmErrorResponse(error: unknown): Response {
  if (error instanceof DeepSeekClientError) {
    const payload: SafeLLMError = {
      status: "error",
      error: { code: error.code, message: error.message, retryable: error.retryable, ...(error.finishReason ? { finish_reason: error.finishReason } : {}) },
    };
    return Response.json(payload, { status: httpStatus(error) });
  }
  const payload: SafeLLMError = {
    status: "error",
    error: { code: "WORKFLOW_FAILED", message: "LLM Workflow 执行失败，且未产生接受结论。", retryable: false },
  };
  return Response.json(payload, { status: 502 });
}
