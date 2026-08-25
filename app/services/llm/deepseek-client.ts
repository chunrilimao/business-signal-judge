import type { TokenUsage } from "../../domain/llm";

export type DeepSeekErrorCode =
  | "CONFIG_MISSING"
  | "AUTHENTICATION_FAILED"
  | "INSUFFICIENT_BALANCE"
  | "INVALID_REQUEST"
  | "RATE_LIMITED"
  | "UPSTREAM_UNAVAILABLE"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "EMPTY_OUTPUT"
  | "OUTPUT_TRUNCATED"
  | "INVALID_JSON"
  | "INVALID_RESPONSE"
  | "INVALID_SCHEMA";

export class DeepSeekClientError extends Error {
  constructor(
    public readonly code: DeepSeekErrorCode,
    message: string,
    public readonly retryable: boolean,
    public readonly status?: number,
    public readonly apiCalls = 0,
    public readonly usage?: TokenUsage,
    public readonly finishReason?: string,
  ) {
    super(message);
    this.name = "DeepSeekClientError";
  }
}

export interface JSONCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  validate?: (data: unknown) => void;
}

export interface JSONCompletionResult {
  data: unknown;
  usage?: TokenUsage;
  model?: string;
  apiCalls: number;
  finishReason?: string;
}

export interface StructuredJSONClient {
  readonly provider: "deepseek";
  readonly model: string;
  readonly thinking: true;
  readonly reasoningEffort: "high";
  readonly temperature: 0.1;
  completeJSON(request: JSONCompletionRequest): Promise<JSONCompletionResult>;
}

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface DeepSeekClientOptions {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  reasoningEffort?: string;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseMs?: number;
  fetchImpl?: FetchLike;
  sleep?: (milliseconds: number) => Promise<void>;
}

interface ChatCompletionEnvelope {
  model?: unknown;
  choices?: Array<{
    finish_reason?: string;
    message?: { content?: string | null };
  }>;
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    total_tokens?: unknown;
  };
}

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-v4-pro";
const DEFAULT_REASONING_EFFORT = "high";

function optionalTokenCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function extractUsage(usage: ChatCompletionEnvelope["usage"]): TokenUsage | undefined {
  if (!usage) return undefined;
  const normalized: TokenUsage = {
    prompt_tokens: optionalTokenCount(usage.prompt_tokens),
    completion_tokens: optionalTokenCount(usage.completion_tokens),
    total_tokens: optionalTokenCount(usage.total_tokens),
  };
  return Object.values(normalized).some((value) => value !== undefined) ? normalized : undefined;
}

function combineUsage(...values: Array<TokenUsage | undefined>): TokenUsage | undefined {
  const total = (field: keyof TokenUsage): number | undefined => {
    const present = values.flatMap((value) => value?.[field] === undefined ? [] : [value[field]]);
    return present.length > 0 ? present.reduce((sum, value) => sum + value, 0) : undefined;
  };
  const combined = {
    prompt_tokens: total("prompt_tokens"),
    completion_tokens: total("completion_tokens"),
    total_tokens: total("total_tokens"),
  };
  return Object.values(combined).some((value) => value !== undefined) ? combined : undefined;
}

function apparentTruncatedJSON(content: string): boolean {
  const trimmed = content.trim();
  return (trimmed.startsWith("{") && !trimmed.endsWith("}")) || (trimmed.startsWith("[") && !trimmed.endsWith("]"));
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function statusError(status: number): DeepSeekClientError {
  if (status === 401) return new DeepSeekClientError("AUTHENTICATION_FAILED", "DeepSeek API Key 无效，请检查服务端配置。", false, status);
  if (status === 402) return new DeepSeekClientError("INSUFFICIENT_BALANCE", "DeepSeek 账户余额不足。", false, status);
  if (status === 400 || status === 422) return new DeepSeekClientError("INVALID_REQUEST", "DeepSeek 请求参数无效。", false, status);
  if (status === 429) return new DeepSeekClientError("RATE_LIMITED", "DeepSeek 请求过快，请稍后重试。", true, status);
  if (status === 500 || status === 503) return new DeepSeekClientError("UPSTREAM_UNAVAILABLE", "DeepSeek 服务暂时不可用。", true, status);
  return new DeepSeekClientError("UPSTREAM_UNAVAILABLE", `DeepSeek 服务返回错误状态 ${status}。`, status >= 500, status);
}

function normalizeRequestError(error: unknown): DeepSeekClientError {
  if (error instanceof DeepSeekClientError) return error;
  if (error instanceof DOMException && error.name === "AbortError") {
    return new DeepSeekClientError("TIMEOUT", "DeepSeek 请求超时。", true);
  }
  return new DeepSeekClientError("NETWORK_ERROR", "无法连接 DeepSeek 服务。", true);
}

export class DeepSeekClient implements StructuredJSONClient {
  readonly provider = "deepseek" as const;
  readonly model: string;
  readonly thinking = true as const;
  readonly reasoningEffort = "high" as const;
  readonly temperature = 0.1 as const;
  private readonly apiKey: string;
  private readonly configuredReasoningEffort: string;
  private readonly endpoint: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryBaseMs: number;
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (milliseconds: number) => Promise<void>;

  constructor(options: DeepSeekClientOptions = {}) {
    this.apiKey = options.apiKey ?? process.env.DEEPSEEK_API_KEY ?? "";
    const baseUrl = (options.baseUrl ?? process.env.DEEPSEEK_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.endpoint = `${baseUrl}/chat/completions`;
    this.model = options.model ?? process.env.DEEPSEEK_MODEL ?? DEFAULT_MODEL;
    this.configuredReasoningEffort = options.reasoningEffort ?? process.env.DEEPSEEK_REASONING_EFFORT ?? DEFAULT_REASONING_EFFORT;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    const requestedRetries = options.maxRetries ?? 2;
    this.maxRetries = Number.isFinite(requestedRetries) ? Math.max(0, Math.min(2, Math.floor(requestedRetries))) : 2;
    this.retryBaseMs = options.retryBaseMs ?? 300;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.sleep = options.sleep ?? delay;
  }

  async completeJSON(request: JSONCompletionRequest): Promise<JSONCompletionResult> {
    if (!this.apiKey.trim()) {
      throw new DeepSeekClientError("CONFIG_MISSING", "尚未配置 DEEPSEEK_API_KEY，请在服务端 .env.local 中设置。", false);
    }
    if (this.configuredReasoningEffort !== DEFAULT_REASONING_EFFORT) {
      throw new DeepSeekClientError("INVALID_REQUEST", "DEEPSEEK_REASONING_EFFORT 必须设置为 high。", false);
    }

    let lastError: DeepSeekClientError | undefined;
    let accumulatedUsage: TokenUsage | undefined;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        const completion = await this.makeRequest(request);
        accumulatedUsage = combineUsage(accumulatedUsage, completion.usage);
        return { ...completion, usage: accumulatedUsage, apiCalls: attempt + 1 };
      } catch (error) {
        const normalized = normalizeRequestError(error);
        lastError = normalized;
        accumulatedUsage = combineUsage(accumulatedUsage, normalized.usage);
        if (!normalized.retryable || attempt === this.maxRetries) {
          throw new DeepSeekClientError(
            normalized.code,
            normalized.message,
            normalized.retryable,
            normalized.status,
            attempt + 1,
            accumulatedUsage,
            normalized.finishReason,
          );
        }
        await this.sleep(this.retryBaseMs * (2 ** attempt));
      }
    }
    throw lastError ?? new DeepSeekClientError("UPSTREAM_UNAVAILABLE", "DeepSeek 请求失败。", false);
  }

  private async makeRequest(request: JSONCompletionRequest): Promise<Omit<JSONCompletionResult, "apiCalls">> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: "system", content: request.systemPrompt },
            { role: "user", content: request.userPrompt },
          ],
          response_format: { type: "json_object" },
          thinking: { type: "enabled" },
          reasoning_effort: this.reasoningEffort,
          temperature: this.temperature,
          max_tokens: request.maxTokens,
          stream: false,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) throw statusError(response.status);

    let envelope: ChatCompletionEnvelope;
    try {
      envelope = await response.json() as ChatCompletionEnvelope;
    } catch {
      throw new DeepSeekClientError("INVALID_RESPONSE", "DeepSeek 返回了无法解析的响应。", false);
    }
    const choice = envelope.choices?.[0];
    const usage = extractUsage(envelope.usage);
    const finishReason = typeof choice?.finish_reason === "string" ? choice.finish_reason : undefined;
    const content = choice?.message?.content?.trim();
    if (!content) {
      if (finishReason === "length") {
        throw new DeepSeekClientError("OUTPUT_TRUNCATED", "DeepSeek JSON 输出因长度限制被截断。", true, undefined, 0, usage, finishReason);
      }
      throw new DeepSeekClientError("EMPTY_OUTPUT", "DeepSeek 返回了空内容。", true, undefined, 0, usage, finishReason);
    }
    let data: unknown;
    try {
      data = JSON.parse(content) as unknown;
    } catch {
      if (finishReason === "length" || apparentTruncatedJSON(content)) {
        throw new DeepSeekClientError("OUTPUT_TRUNCATED", "DeepSeek JSON 输出疑似被截断。", true, undefined, 0, usage, finishReason);
      }
      throw new DeepSeekClientError("INVALID_JSON", "DeepSeek 返回的内容不是有效 JSON。", true, undefined, 0, usage, finishReason);
    }
    if (request.validate) {
      try {
        request.validate(data);
      } catch {
        throw new DeepSeekClientError("INVALID_SCHEMA", "DeepSeek JSON 输出不符合结构化 Schema。", true, undefined, 0, usage, finishReason);
      }
    }
    return {
      data,
      usage,
      model: typeof envelope.model === "string" && envelope.model.trim() ? envelope.model.trim() : undefined,
      finishReason,
    };
  }
}

export function createDeepSeekClient(): DeepSeekClient {
  return new DeepSeekClient();
}
