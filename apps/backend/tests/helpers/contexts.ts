import type { ActionContext } from "../../src/application/shared/action-context";

export function adminCtx(id = "admin-1"): ActionContext {
  return { actor: { kind: "admin", id }, requestId: "req-12345678" };
}

export const systemCtx: ActionContext = { actor: { kind: "system" }, requestId: "startup" };
