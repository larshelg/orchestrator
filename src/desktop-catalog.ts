import type { Session } from "./store.js";

const bootstrap = ["get_server_info", "register_session"];
const mail = ["get_inbox", "ack_message", "send_message", "inspect_attempt"];
const execution = [
  "claim_task",
  "update_progress",
  "report_blocker",
  "complete_task",
  "fail_task",
];

export function visibleTo(
  role: Session["role"] | "observer" | "revoked" | undefined,
  name: string,
) {
  if (role === "observer" || role === "revoked")
    return (
      name === "get_server_info" ||
      (role === "observer" && name === "show_mission_control")
    );
  if (bootstrap.includes(name)) return true;
  // Desktop can cache the first list. The view still checks access on every read.
  if (!role) return name === "show_mission_control";
  if (mail.includes(name)) return true;
  if (name === "collect_changes") return role === "worker";
  if (execution.includes(name)) return role !== "coordinator";
  if (name === "delegate_objective" || name === "apply_integration")
    return role === "coordinator";
  return role !== "worker";
}
