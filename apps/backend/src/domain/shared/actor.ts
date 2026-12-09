/** Siapa yang melakukan aksi. Format string: 00 §6. */
export type Actor =
  | { kind: "admin"; id: string }
  | { kind: "user"; id: string }
  | { kind: "guest"; email: string }
  | { kind: "system" }
  | { kind: "webhook"; provider: "midtrans" }
  | { kind: "anonymous" };

export const SYSTEM_ACTOR: Actor = { kind: "system" };
export const ANONYMOUS_ACTOR: Actor = { kind: "anonymous" };

export function actorToString(actor: Actor): string {
  switch (actor.kind) {
    case "admin":
      return `admin:${actor.id}`;
    case "user":
      return `user:${actor.id}`;
    case "guest":
      return `guest:${actor.email.toLowerCase()}`;
    case "system":
      return "system";
    case "webhook":
      return actor.provider;
    case "anonymous":
      return "anonymous";
  }
}

/**
 * String untuk kolom audit (created_by, updated_by, deleted_by). Actor
 * anonymous tidak boleh menulis ke DB: kalau sampai sini, ada controller yang
 * lupa memasang guard sesi. Ini pengaman terakhir, bukan validasi input.
 */
export function actorToAuditString(actor: Actor): string {
  if (actor.kind === "anonymous") {
    throw new Error("anonymous actor cannot write data");
  }
  return actorToString(actor);
}
