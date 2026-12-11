import type { AdministratorRepository } from "../../domain/access/administrator.repository";
import type { UserAccountRepository } from "../../domain/account/user-account.repository";

export interface ActorNameDeps {
  administrators: Pick<AdministratorRepository, "findByIds">;
  userAccounts: Pick<UserAccountRepository, "findByIds">;
}

/** Bagian setelah `prefix`, atau null kalau actor bukan tipe itu. */
function idOf(actor: string, prefix: "admin:" | "user:" | "guest:"): string | null {
  return actor.startsWith(prefix) ? actor.slice(prefix.length) : null;
}

/**
 * String actor kolom audit (00 §6) → nama yang boleh tampil di UI admin. Nama dibaca sekaligus per
 * tipe. Actor yang tidak dikenal atau tidak ditemukan (mis. admin terhapus) tetap string aslinya.
 */
export async function resolveActorNames(
  deps: ActorNameDeps,
  actors: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(actors)];
  const idsOf = (prefix: "admin:" | "user:") =>
    unique.flatMap((actor) => idOf(actor, prefix) ?? []);
  const [admins, users] = await Promise.all([
    deps.administrators.findByIds(idsOf("admin:")),
    deps.userAccounts.findByIds(idsOf("user:")),
  ]);
  const names = new Map<string, string>([
    ["system", "System"],
    ["midtrans", "Midtrans"],
    ...admins.map((a): [string, string] => [`admin:${a.id}`, a.name]),
    ...users.map((u): [string, string] => [`user:${u.id}`, u.name.trim() || u.email]),
  ]);
  return new Map(
    unique.map((actor) => [actor, names.get(actor) ?? idOf(actor, "guest:") ?? actor]),
  );
}
