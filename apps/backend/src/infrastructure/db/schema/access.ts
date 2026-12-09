import { sql } from "drizzle-orm";
import { boolean, index, pgTable, text, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { auditColumns } from "./audit-columns";
import { admin_auth_users } from "./auth-admin";

export const roles = pgTable(
  "roles",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    isSystem: boolean("is_system").default(false).notNull(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("roles_name_unique").on(sql`lower(${t.name})`).where(sql`${t.deletedAt} is null`),
    index("roles_deleted_at_idx").on(t.deletedAt),
  ],
);

export const permissions = pgTable(
  "permissions",
  {
    id: uuid("id").primaryKey(),
    code: varchar("code", { length: 100 }).notNull(),
    module: varchar("module", { length: 50 }).notNull(),
    action: varchar("action", { length: 50 }).notNull(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("permissions_code_unique").on(t.code).where(sql`${t.deletedAt} is null`),
    index("permissions_deleted_at_idx").on(t.deletedAt),
  ],
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: uuid("id").primaryKey(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("role_permissions_role_permission_unique")
      .on(t.roleId, t.permissionId)
      .where(sql`${t.deletedAt} is null`),
    index("role_permissions_role_id_idx").on(t.roleId),
    index("role_permissions_permission_id_idx").on(t.permissionId),
    index("role_permissions_deleted_at_idx").on(t.deletedAt),
  ],
);

export const administrators = pgTable(
  "administrators",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id),
    // Akun login better-auth admin. Bertipe text mengikuti admin_auth_users.id. NULL untuk admin
    // yang sudah di-soft-delete (akun login-nya di-hard-delete, FK di-set null).
    authUserId: text("auth_user_id").references(() => admin_auth_users.id, {
      onDelete: "set null",
    }),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("administrators_email_unique").on(t.email).where(sql`${t.deletedAt} is null`),
    // Unik penuh (bukan partial): NULL boleh banyak di Postgres, dan baris soft delete selalu NULL.
    uniqueIndex("administrators_auth_user_id_unique").on(t.authUserId),
    index("administrators_role_id_idx").on(t.roleId),
    index("administrators_deleted_at_idx").on(t.deletedAt),
  ],
);
