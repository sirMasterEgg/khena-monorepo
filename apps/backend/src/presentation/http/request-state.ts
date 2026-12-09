import type { ActionContext } from "../../application/shared/action-context";
import { type Actor, ANONYMOUS_ACTOR } from "../../domain/shared/actor";

interface RequestState {
  requestId: string;
  startedAt: number;
  actor: Actor;
}

// WeakMap dikunci ke objek Request: terisolasi per request dan otomatis
// ter-GC saat request selesai (pola yang sama dengan logger plugin lama).
const states = new WeakMap<Request, RequestState>();
const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

export function initRequestState(request: Request): RequestState {
  const incoming = request.headers.get("x-request-id");
  const state: RequestState = {
    requestId: incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : crypto.randomUUID(),
    startedAt: performance.now(),
    actor: ANONYMOUS_ACTOR,
  };
  states.set(request, state);
  return state;
}

export function getRequestState(request: Request): RequestState {
  return states.get(request) ?? initRequestState(request);
}

/** Dipanggil plugin sesi (instruksi 04) setelah sesi valid. */
export function setRequestActor(request: Request, actor: Actor): void {
  getRequestState(request).actor = actor;
}

/** ActionContext untuk use case dari request ini. */
export function contextOf(request: Request): ActionContext {
  const { actor, requestId } = getRequestState(request);
  return { actor, requestId };
}
