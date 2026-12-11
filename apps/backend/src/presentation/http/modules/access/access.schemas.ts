import { t } from "elysia";

// Skema response untuk DTO di @khena/shared/dto/access.ts.
const roleRef = t.Object({ id: t.String(), name: t.String() });
const audit = {
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
};

/** Aturan nama administrator, dipakai kelola admin dan profil sendiri. */
export const administratorName = t.String({ minLength: 2, maxLength: 255 });

export const meSchema = t.Object({
  id: t.String(),
  name: t.String(),
  email: t.String(),
  role: roleRef,
  permissions: t.Array(t.String()),
});

export const administratorSchema = t.Object({
  id: t.String(),
  name: t.String(),
  email: t.String(),
  role: roleRef,
  ...audit,
});

export const roleSchema = t.Object({
  id: t.String(),
  name: t.String(),
  description: t.Union([t.String(), t.Null()]),
  isSystem: t.Boolean(),
  permissions: t.Array(t.String()),
  ...audit,
});

export const permissionSchema = t.Object({
  code: t.String(),
  module: t.String(),
  action: t.String(),
});

export const csrfTokenSchema = t.Object({ csrfToken: t.String() });

export const idParams = t.Object({ id: t.String({ format: "uuid" }) });

export const searchQuery = { search: t.Optional(t.String({ maxLength: 100 })) };
