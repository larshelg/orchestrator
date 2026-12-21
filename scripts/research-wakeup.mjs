// Experiment 7. A new assignment wake-up can start work only on a fresh
// successful claim. A running attempt needs a separate recovery decision.
import { promptFor } from "./research-fixture.mjs";

export async function wake({
  call,
  worker,
  reviewer,
  attemptId,
  prompt,
  ready,
  execute,
}) {
  if (prompt !== promptFor(attemptId)) return "wrong_prompt";
  const registered = await call("register_session");
  const session = registered.structuredContent?.session;
  if (
    registered.isError ||
    session?.id !== worker ||
    session.role !== "worker" ||
    session.supervisor !== reviewer
  )
    return "wrong_identity";
  const inspected = await call("inspect_attempt", { attemptId });
  const info = inspected.structuredContent;
  if (inspected.isError || !info?.current || info.attempt.worker !== worker)
    return "stale";
  if (info.receipt) return "reported";
  if (info.taskState !== "assigned") return "inspect";
  await ready?.();
  const claimed = await call("claim_task", { attemptId });
  if (claimed.isError) return "claim_denied";
  const claim = claimed.structuredContent;
  if (
    claim?.attemptId !== attemptId ||
    claim.reviewer !== reviewer ||
    claim.workspace ||
    claim.criteria !== "Record one synthetic action."
  )
    return "inspect";
  const evidence = await execute();
  const result = await call("complete_task", {
    attemptId,
    summary: "Action recorded",
    evidence,
  });
  return result.isError ? "inspect" : "reported_now";
}
