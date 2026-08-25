import type { WorkflowDecision } from "../domain/llm";

export const DECISION_COPY: Record<WorkflowDecision, { label: string; detail: string }> = {
  accept: { label: "Include in Daily", detail: "自动进入当日日报" },
  watch: { label: "Hold", detail: "边界商业信号，当前不进入日报" },
  reject: { label: "Filtered", detail: "自动过滤" },
};
