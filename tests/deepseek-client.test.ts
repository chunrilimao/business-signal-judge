import assert from "node:assert/strict";
import test from "node:test";
import { DeepSeekClient, DeepSeekClientError, type DeepSeekClientOptions } from "../app/services/llm/deepseek-client";

const request = { systemPrompt: "Output JSON only.", userPrompt: "test", maxTokens: 100 };

function success(value: unknown, usage?: Record<string, unknown>): Response {
  return Response.json({ model: "deepseek-v4-pro-response", choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }], usage });
}

function output(content: string | null, finishReason = "stop", usage?: Record<string, unknown>): Response {
  return Response.json({ model: "deepseek-v4-pro-response", choices: [{ finish_reason: finishReason, message: { content } }], usage });
}

test("request explicitly enables thinking and high reasoning effort", async () => {
  let requestBody: Record<string, unknown> | undefined;
  const fetchImpl: NonNullable<DeepSeekClientOptions["fetchImpl"]> = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return success({ decision: "reject", reason: "test" }, { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 });
  };
  const client = new DeepSeekClient({ apiKey: "test-key", fetchImpl, maxRetries: 0 });
  const result = await client.completeJSON(request);
  assert.equal(requestBody?.model, "deepseek-v4-pro");
  assert.deepEqual(requestBody?.thinking, { type: "enabled" });
  assert.equal(requestBody?.reasoning_effort, "high");
  assert.deepEqual(requestBody?.response_format, { type: "json_object" });
  assert.equal(requestBody?.temperature, 0.1);
  assert.deepEqual(result.usage, { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 });
  assert.equal(result.model, "deepseek-v4-pro-response");
  assert.equal(result.apiCalls, 1);
});

test("missing usage fields are ignored safely", async () => {
  const fetchImpl: NonNullable<DeepSeekClientOptions["fetchImpl"]> = async () =>
    success({ decision: "reject", reason: "test" }, { prompt_tokens: 5 });
  const client = new DeepSeekClient({ apiKey: "test-key", fetchImpl, maxRetries: 0 });
  const result = await client.completeJSON(request);
  assert.deepEqual(result.usage, { prompt_tokens: 5, completion_tokens: undefined, total_tokens: undefined });
});

test("invalid JSON output fails safely", async () => {
  const fetchImpl: NonNullable<DeepSeekClientOptions["fetchImpl"]> = async () =>
    Response.json({ choices: [{ finish_reason: "stop", message: { content: "not-json" } }] });
  const client = new DeepSeekClient({ apiKey: "test-key", fetchImpl, maxRetries: 0 });
  await assert.rejects(
    () => client.completeJSON(request),
    (error: unknown) => error instanceof DeepSeekClientError && error.code === "INVALID_JSON",
  );
});

test("429 and 503 responses use finite retry with backoff", async () => {
  const statuses = [429, 503];
  let attempts = 0;
  const delays: number[] = [];
  const fetchImpl: NonNullable<DeepSeekClientOptions["fetchImpl"]> = async () => {
    const status = statuses[attempts];
    attempts += 1;
    return status ? new Response(null, { status }) : success({ decision: "reject", reason: "test" });
  };
  const client = new DeepSeekClient({
    apiKey: "test-key",
    fetchImpl,
    maxRetries: 2,
    retryBaseMs: 10,
    sleep: async (milliseconds) => { delays.push(milliseconds); },
  });
  const output = await client.completeJSON(request);
  assert.deepEqual(output.data, { decision: "reject", reason: "test" });
  assert.equal(attempts, 3);
  assert.equal(output.apiCalls, 3);
  assert.deepEqual(delays, [10, 20]);
});

test("timeout retries once and then succeeds", async () => {
  let attempts = 0;
  const fetchImpl: NonNullable<DeepSeekClientOptions["fetchImpl"]> = async () => {
    attempts += 1;
    if (attempts === 1) throw new DOMException("aborted", "AbortError");
    return success({ decision: "reject", reason: "test" });
  };
  const client = new DeepSeekClient({ apiKey: "test-key", fetchImpl, maxRetries: 1, sleep: async () => {} });
  const result = await client.completeJSON(request);
  assert.equal(attempts, 2);
  assert.equal(result.apiCalls, 2);
});

test("retry count is capped for persistent upstream failures", async () => {
  let attempts = 0;
  const fetchImpl: NonNullable<DeepSeekClientOptions["fetchImpl"]> = async () => {
    attempts += 1;
    return new Response(null, { status: 503 });
  };
  const client = new DeepSeekClient({ apiKey: "test-key", fetchImpl, maxRetries: 99, sleep: async () => {} });
  await assert.rejects(
    () => client.completeJSON(request),
    (error: unknown) => error instanceof DeepSeekClientError && error.apiCalls === 3,
  );
  assert.equal(attempts, 3);
});

test("missing API key returns a clear configuration error without a request", async () => {
  let called = false;
  const fetchImpl: NonNullable<DeepSeekClientOptions["fetchImpl"]> = async () => {
    called = true;
    return success({});
  };
  const client = new DeepSeekClient({ apiKey: "", fetchImpl });
  await assert.rejects(
    () => client.completeJSON(request),
    (error: unknown) => error instanceof DeepSeekClientError && error.code === "CONFIG_MISSING",
  );
  assert.equal(called, false);
});

test("empty output retries once and then succeeds while counting usage and calls", async () => {
  let attempts = 0;
  const fetchImpl: NonNullable<DeepSeekClientOptions["fetchImpl"]> = async () => {
    attempts += 1;
    return attempts === 1
      ? output("   ", "stop", { prompt_tokens: 3, completion_tokens: 0, total_tokens: 3 })
      : success({ decision: "reject", reason: "test" }, { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 });
  };
  const client = new DeepSeekClient({ apiKey: "test-key", fetchImpl, maxRetries: 2, sleep: async () => {} });
  const result = await client.completeJSON(request);
  assert.equal(result.apiCalls, 2);
  assert.deepEqual(result.usage, { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9 });
});

test("three empty outputs fail safely as EMPTY_OUTPUT", async () => {
  let attempts = 0;
  const client = new DeepSeekClient({
    apiKey: "test-key",
    fetchImpl: async () => { attempts += 1; return output(null); },
    maxRetries: 2,
    sleep: async () => {},
  });
  await assert.rejects(
    () => client.completeJSON(request),
    (error: unknown) => error instanceof DeepSeekClientError && error.code === "EMPTY_OUTPUT" && error.apiCalls === 3,
  );
  assert.equal(attempts, 3);
});

test("finish_reason length with truncated JSON retries and records finish reason", async () => {
  let attempts = 0;
  const client = new DeepSeekClient({
    apiKey: "test-key",
    fetchImpl: async () => {
      attempts += 1;
      return attempts === 1 ? output('{"decision":"reject"', "length") : success({ decision: "reject", reason: "test" });
    },
    maxRetries: 2,
    sleep: async () => {},
  });
  const result = await client.completeJSON(request);
  assert.equal(result.apiCalls, 2);
  assert.equal(result.finishReason, "stop");
});

test("three truncated JSON outputs fail safely as OUTPUT_TRUNCATED", async () => {
  const client = new DeepSeekClient({
    apiKey: "test-key",
    fetchImpl: async () => output('{"decision":"reject"', "length"),
    maxRetries: 2,
    sleep: async () => {},
  });
  await assert.rejects(
    () => client.completeJSON(request),
    (error: unknown) => error instanceof DeepSeekClientError
      && error.code === "OUTPUT_TRUNCATED"
      && error.apiCalls === 3
      && error.finishReason === "length",
  );
});

test("invalid schema uses the same bounded retry path", async () => {
  let attempts = 0;
  const client = new DeepSeekClient({
    apiKey: "test-key",
    fetchImpl: async () => {
      attempts += 1;
      return success(attempts === 1 ? { decision: "reject" } : { decision: "reject", reason: "test" });
    },
    maxRetries: 2,
    sleep: async () => {},
  });
  const result = await client.completeJSON({
    ...request,
    validate: (data) => {
      if (typeof data !== "object" || data === null || !("reason" in data)) throw new Error("invalid schema");
    },
  });
  assert.equal(result.apiCalls, 2);
});

test("three schema-invalid outputs fail safely without a default decision", async () => {
  const client = new DeepSeekClient({
    apiKey: "test-key",
    fetchImpl: async () => success({ decision: "accept" }),
    maxRetries: 2,
    sleep: async () => {},
  });
  await assert.rejects(
    () => client.completeJSON({ ...request, validate: () => { throw new Error("invalid schema"); } }),
    (error: unknown) => error instanceof DeepSeekClientError && error.code === "INVALID_SCHEMA" && error.apiCalls === 3,
  );
});

test("retries preserve prompt, article payload, model, and reasoning configuration", async () => {
  const bodies: string[] = [];
  const client = new DeepSeekClient({
    apiKey: "test-key",
    fetchImpl: async (_input, init) => {
      bodies.push(String(init?.body));
      return bodies.length < 3 ? output("") : success({ decision: "reject", reason: "test" });
    },
    maxRetries: 2,
    sleep: async () => {},
  });
  const stableRequest = { systemPrompt: "Frozen prompt", userPrompt: '{"raw_text":"Frozen article"}', maxTokens: 4096 };
  const result = await client.completeJSON(stableRequest);
  assert.equal(result.apiCalls, 3);
  assert.equal(new Set(bodies).size, 1);
  const body = JSON.parse(bodies[0]) as Record<string, unknown>;
  assert.equal(body.model, "deepseek-v4-pro");
  assert.deepEqual(body.thinking, { type: "enabled" });
  assert.equal(body.reasoning_effort, "high");
  assert.equal(body.max_tokens, 4096);
});
