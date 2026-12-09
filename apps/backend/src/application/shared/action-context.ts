import type { Actor } from "../../domain/shared/actor";

/** Konteks setiap eksekusi use case. Dibuat presentation dari request. */
export interface ActionContext {
  actor: Actor;
  /** Sama dengan header X-Request-Id; mengikat log request, action, dan client. */
  requestId: string;
}
