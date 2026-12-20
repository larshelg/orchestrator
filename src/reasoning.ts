// Vocabulary shared by Desktop, the reviewer tools and the assignment ledger.
// A particular model or transport may support only a subset.
export const efforts = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
  "ultra",
] as const;
export type Effort = (typeof efforts)[number];
export type EffortRange = { min: Effort; max: Effort };
export type WorkerSettings = {
  workerId: string;
  turnId: string;
  model: string;
  effort: Effort | null;
};

export function rank(value: Effort) {
  const index = efforts.indexOf(value);
  if (index < 0) throw Error("Unknown reasoning effort.");
  return index;
}

export function checkEffort(value: Effort | undefined, range?: EffortRange) {
  if (value !== undefined) rank(value);
  if (
    range &&
    (value === undefined ||
      rank(value) < rank(range.min) ||
      rank(value) > rank(range.max))
  )
    throw Error(
      `Choose a Worker effort in the delegated range ${range.min}–${range.max}.`,
    );
}

export function delivery(threadId: string, effort: Effort | null) {
  if (effort !== null) rank(effort);
  return {
    desktop: { threadId, ...(effort ? { thinking: effort } : {}) },
    localCliOptions: effort ? ["-c", `model_reasoning_effort="${effort}"`] : [],
  };
}

export function effortStatus(a: {
  requested_effort: Effort | null;
  observed_effort: Effort | null;
}) {
  if (!a.observed_effort) return a.requested_effort ? "unverified" : "default";
  return a.requested_effort && a.requested_effort !== a.observed_effort
    ? "mismatch"
    : "observed";
}
