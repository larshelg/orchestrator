// Only fixed guidance crosses a process boundary. Do not attach command,
// provider, filesystem or user input to these diagnostics.
const actions = {
  STALE_BUILD:
    "Reconnect to the pinned Coordinator release. Verify the build and board schema before retrying.",
  RUNNER_MISSING:
    "Check the installed runner and start it for the selected reviewer and harness.",
  EXECUTABLE_MISSING:
    "Install the selected executable and check its configured location. Do not switch providers.",
  UNSUPPORTED_VERSION:
    "Use a supported version of the selected harness and verify its ACP capabilities.",
  PERMISSION_REQUIRED:
    "Check the reviewer permission, active approval and remaining budget with the operator.",
  UNSUPPORTED_REPOSITORY:
    "Run workspace preflight and resolve the reported source or ownership issues before assignment.",
  TIMEOUT:
    "Inspect the current attempt, receipt and process state before retrying.",
  DELIVERY_FAILED:
    "Check Desktop availability and the delivery receipt before retrying.",
  SCHEMA_MISMATCH:
    "Upgrade the board only after checking the pin, backup and rehearsal with pnpm run board check.",
  VERIFICATION_FAILED:
    "Inspect the verification policy, inputs, output limit and cleanup before a fresh check.",
  INVALID_REQUEST: "Check the command arguments and the selected reviewer.",
  OPERATION_FAILED:
    "Check the local installation and current board state before retrying.",
};
export type FailureCode = keyof typeof actions;
export function diagnostic(code: FailureCode) {
  return { code, action: actions[code] };
}
export function guidance(code: FailureCode) {
  return `[${code}] ${actions[code]}`;
}
export class OperatorError extends Error {
  readonly code: FailureCode;
  constructor(code: FailureCode, context = "") {
    super(context ? `${context} ${guidance(code)}` : guidance(code));
    this.code = code;
  }
}
export function failureCode(
  error: unknown,
  fallback: FailureCode = "OPERATION_FAILED",
): FailureCode {
  if (error instanceof OperatorError) return error.code;
  if (error instanceof Error) {
    if (error.name === "ZodError" || error instanceof SyntaxError)
      return "INVALID_REQUEST";
    if ("code" in error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR")
        return "EXECUTABLE_MISSING";
      if (error.code === "EACCES" || error.code === "EPERM")
        return "PERMISSION_REQUIRED";
      if (error.code === "ETIMEDOUT") return "TIMEOUT";
    }
  }
  return fallback;
}
export function probeFailure(state: string): FailureCode | undefined {
  switch (state) {
    case "available":
      return;
    case "missing":
      return "EXECUTABLE_MISSING";
    case "incompatible":
      return "UNSUPPORTED_VERSION";
    case "timeout":
      return "TIMEOUT";
    case "unverified":
      return "PERMISSION_REQUIRED";
    default:
      return "RUNNER_MISSING";
  }
}
