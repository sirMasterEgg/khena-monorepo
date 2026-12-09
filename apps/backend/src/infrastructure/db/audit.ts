import { type Actor, actorToAuditString } from "../../domain/shared/actor";

/** Kolom audit untuk INSERT. updated_* ikut diisi supaya tidak pernah kosong. */
export function auditInsert(actor: Actor) {
  const by = actorToAuditString(actor);
  const now = new Date();
  return { createdAt: now, createdBy: by, updatedAt: now, updatedBy: by };
}

/** Kolom audit untuk UPDATE. */
export function auditUpdate(actor: Actor) {
  return { updatedAt: new Date(), updatedBy: actorToAuditString(actor) };
}

/** Kolom audit untuk SOFT DELETE (00 §5.3). */
export function auditDelete(actor: Actor) {
  const by = actorToAuditString(actor);
  const now = new Date();
  return { deletedAt: now, deletedBy: by, updatedAt: now, updatedBy: by };
}
