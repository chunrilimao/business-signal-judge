import type { BusinessEvidenceType, DailyWorthinessResult, EvidenceJudgeResult, ImpactJudgeResult, PureLLMJudgeResult, RelevanceJudgeResult, ScopeGateResult } from "../../domain/llm";

type UnknownRecord = Record<string, unknown>;

export const RELEVANCE_JUDGE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["decision", "reason"],
  properties: {
    decision: { type: "string", enum: ["accept", "reject"] },
    reason: { type: "string", minLength: 1 },
  },
} as const;

export const IMPACT_JUDGE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["has_valid_mechanism", "fact", "business_change", "budget_effect", "final_reason"],
  properties: {
    has_valid_mechanism: { type: "boolean" },
    fact: { type: "string" },
    business_change: { type: "string" },
    budget_effect: { type: "string" },
    final_reason: { type: "string", minLength: 1 },
  },
} as const;

const BUSINESS_EVIDENCE_TYPES = [
  "business_result",
  "commercial_product",
  "platform_change",
  "ecosystem_change",
  "business_rule",
  "resource_allocation",
  "observed_event",
] as const satisfies readonly BusinessEvidenceType[];

export const EVIDENCE_JUDGE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["has_business_evidence", "evidence_level", "evidence_type", "evidence_text", "reason"],
  properties: {
    has_business_evidence: { type: "boolean" },
    evidence_level: { type: "string", enum: ["A", "B", "C", "N"] },
    evidence_type: {
      type: "array",
      uniqueItems: true,
      items: { type: "string", enum: BUSINESS_EVIDENCE_TYPES },
    },
    evidence_text: { type: "string" },
    reason: { type: "string", minLength: 1 },
  },
} as const;

export const SCOPE_GATE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["commercial_scope", "reason"],
  properties: {
    commercial_scope: { type: "string", enum: ["high", "medium", "low"] },
    reason: { type: "string", minLength: 1 },
  },
} as const;

export const DAILY_WORTHINESS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["decision", "priority", "reason"],
  properties: {
    decision: { type: "string", enum: ["accept", "watch", "reject"] },
    priority: { type: "string", enum: ["high", "medium", "low"] },
    reason: { type: "string", minLength: 1 },
  },
} as const;

export const PURE_LLM_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["decision", "reason", "impact"],
  properties: {
    decision: { type: "string", enum: ["accept", "reject"] },
    reason: { type: "string", minLength: 1 },
    impact: { type: "string" },
  },
} as const;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: UnknownRecord, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isEvidenceType(value: unknown): value is BusinessEvidenceType {
  return typeof value === "string" && BUSINESS_EVIDENCE_TYPES.includes(value as BusinessEvidenceType);
}

export function parseRelevanceJudgeResult(value: unknown): RelevanceJudgeResult {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["decision", "reason"]) ||
    (value.decision !== "accept" && value.decision !== "reject") ||
    !isNonEmptyString(value.reason)
  ) {
    throw new Error("INVALID_RELEVANCE_SCHEMA");
  }
  return { decision: value.decision, reason: value.reason.trim() };
}

export function parseImpactJudgeResult(value: unknown): ImpactJudgeResult {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["has_valid_mechanism", "fact", "business_change", "budget_effect", "final_reason"]) ||
    typeof value.has_valid_mechanism !== "boolean" ||
    !isString(value.fact) ||
    !isString(value.business_change) ||
    !isString(value.budget_effect) ||
    !isNonEmptyString(value.final_reason)
  ) {
    throw new Error("INVALID_IMPACT_SCHEMA");
  }
  if (value.has_valid_mechanism && (!value.fact.trim() || !value.business_change.trim() || !value.budget_effect.trim())) {
    throw new Error("INVALID_IMPACT_MECHANISM_SCHEMA");
  }
  if (!value.has_valid_mechanism && (value.business_change.trim() || value.budget_effect.trim())) {
    throw new Error("INVALID_IMPACT_VETO_SCHEMA");
  }
  return {
    has_valid_mechanism: value.has_valid_mechanism,
    fact: value.fact.trim(),
    business_change: value.business_change.trim(),
    budget_effect: value.budget_effect.trim(),
    final_reason: value.final_reason.trim(),
  };
}

export function parseEvidenceJudgeResult(value: unknown): EvidenceJudgeResult {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["has_business_evidence", "evidence_level", "evidence_type", "evidence_text", "reason"]) ||
    typeof value.has_business_evidence !== "boolean" ||
    (value.evidence_level !== "A" && value.evidence_level !== "B" && value.evidence_level !== "C" && value.evidence_level !== "N") ||
    !Array.isArray(value.evidence_type) ||
    !value.evidence_type.every(isEvidenceType) ||
    new Set(value.evidence_type).size !== value.evidence_type.length ||
    !isString(value.evidence_text) ||
    !isNonEmptyString(value.reason)
  ) {
    throw new Error("INVALID_EVIDENCE_SCHEMA");
  }
  if (
    value.has_business_evidence &&
    ((value.evidence_level !== "A" && value.evidence_level !== "B" && value.evidence_level !== "C") || value.evidence_type.length === 0 || !value.evidence_text.trim())
  ) {
    throw new Error("INVALID_EVIDENCE_ACCEPT_SCHEMA");
  }
  if (
    !value.has_business_evidence &&
    (value.evidence_level !== "N" || value.evidence_type.length > 0 || value.evidence_text.trim())
  ) {
    throw new Error("INVALID_EVIDENCE_REJECT_SCHEMA");
  }
  return {
    has_business_evidence: value.has_business_evidence,
    evidence_level: value.evidence_level,
    evidence_type: value.evidence_type,
    evidence_text: value.evidence_text.trim(),
    reason: value.reason.trim(),
  };
}

export function parseScopeGateResult(value: unknown): ScopeGateResult {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["commercial_scope", "reason"]) ||
    (value.commercial_scope !== "high" && value.commercial_scope !== "medium" && value.commercial_scope !== "low") ||
    !isNonEmptyString(value.reason)
  ) {
    throw new Error("INVALID_SCOPE_GATE_SCHEMA");
  }
  return { commercial_scope: value.commercial_scope, reason: value.reason.trim() };
}

export function parseDailyWorthinessResult(value: unknown): DailyWorthinessResult {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["decision", "priority", "reason"]) ||
    (value.decision !== "accept" && value.decision !== "watch" && value.decision !== "reject") ||
    (value.priority !== "high" && value.priority !== "medium" && value.priority !== "low") ||
    !isNonEmptyString(value.reason)
  ) {
    throw new Error("INVALID_DAILY_WORTHINESS_SCHEMA");
  }
  return { decision: value.decision, priority: value.priority, reason: value.reason.trim() };
}

export function parsePureLLMJudgeResult(value: unknown): PureLLMJudgeResult {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, ["decision", "reason", "impact"]) ||
    (value.decision !== "accept" && value.decision !== "reject") ||
    !isNonEmptyString(value.reason) ||
    !isString(value.impact)
  ) {
    throw new Error("INVALID_PURE_LLM_SCHEMA");
  }
  if (value.decision === "reject" && value.impact.trim()) {
    throw new Error("INVALID_PURE_LLM_REJECT_SCHEMA");
  }
  if (value.decision === "accept" && !value.impact.trim()) {
    throw new Error("INVALID_PURE_LLM_ACCEPT_SCHEMA");
  }
  return {
    decision: value.decision,
    reason: value.reason.trim(),
    impact: value.impact.trim(),
  };
}
