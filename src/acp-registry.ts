import { registry } from "./acp-adapter.js";
import { openCodeAdapter } from "./opencode.js";
import { antigravityAdapter } from "./antigravity.js";

export const defaultHarness = "opencode";
export const { adapter, harnesses, modelChoices } = registry([
  openCodeAdapter,
  antigravityAdapter,
]);
