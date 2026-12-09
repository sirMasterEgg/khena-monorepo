import { ALL_PERMISSION_CODES } from "@khena/shared";
import type { PermissionRepository } from "../../domain/access/permission.repository";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

/**
 * Menyamakan tabel `permissions` dengan registry di @khena/shared: menambah kode yang belum
 * ada, TIDAK menghapus kode yang sudah tidak ada di registry (role mungkin masih memakainya).
 */
export class SyncPermissionsUseCase implements UseCase<undefined, { inserted: number }> {
  readonly name = "access.permission.sync";

  constructor(private readonly deps: { permissions: PermissionRepository }) {}

  async execute(_input: undefined, ctx: ActionContext): Promise<{ inserted: number }> {
    const existing = new Set((await this.deps.permissions.listAll()).map((p) => p.code));
    const missing = ALL_PERMISSION_CODES.filter((code) => !existing.has(code)).map((code) => {
      const [module = "", action = ""] = code.split(".");
      return { code, module, action };
    });
    if (missing.length === 0) return { inserted: 0 };
    const inserted = await this.deps.permissions.insertMissing(missing, ctx.actor);
    return { inserted };
  }
}
