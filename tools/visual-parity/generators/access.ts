import { PERMISSION_REGISTRY } from "../../../packages/shared/src/permissions";
import { api, both, data, type FixtureSet, ISO, list, ok } from "./lib";

/** Daftar permission: backend lama menyajikannya lewat /permissions, app baru memakai registry bersama. */
const PERMISSIONS = Object.entries(PERMISSION_REGISTRY).flatMap(([module, actions]) =>
  (actions as readonly string[]).map((action) => ({
    id: `perm-${module}-${action}`,
    code: `${module}.${action}`,
    module,
    action,
    description: null,
  })),
);

const code = (module: string, action: string) => `${module}.${action}`;

/** isSystem sengaja false di semua role fixture: badge "System" hanya ada di app baru (dicek e2e). */
const ROLES = [
  {
    id: "role-1",
    name: "Owner",
    description: "Full access to everything",
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    id: "role-2",
    name: "Warehouse Staff",
    description: "Akses stok & PO",
    permissions: [code("stock", "read"), code("stock", "create"), code("product", "read")],
  },
  {
    id: "role-3",
    name: "Cashier",
    description: null,
    permissions: [code("order", "read"), code("order", "create")],
  },
];

const USERS = [
  { id: "adm-1", name: "Admin Khena", email: "admin@khena.com", roleIdx: 0 },
  { id: "adm-2", name: "Rina Gudang", email: "rina@khena.com", roleIdx: 1 },
  { id: "adm-3", name: "Doni Kasir", email: "doni@khena.com", roleIdx: 2 },
];

const audit = { createdAt: ISO.a, createdBy: "adm-1", updatedAt: ISO.b, updatedBy: "adm-1" };

function role(set: FixtureSet, r: (typeof ROLES)[number]) {
  return set === "old" ? r : { ...r, isSystem: false, ...audit };
}

function user(set: FixtureSet, u: (typeof USERS)[number]) {
  const r = ROLES[u.roleIdx];
  if (!r) throw new Error("fixture kosong");
  const ref = { id: r.id, name: r.name };
  const base = { id: u.id, name: u.name, email: u.email, role: ref };
  return set === "old" ? base : { ...base, ...audit };
}

function scenario(set: FixtureSet) {
  const p = api(set);
  const first = USERS[0];
  if (!first) throw new Error("fixture kosong");
  return {
    [`GET ${p}/administrators`]: ok(list(USERS.map((u) => user(set, u)))),
    [`GET ${p}/administrators/:id`]: ok(data(user(set, first))),
    [`GET ${p}/roles`]: ok(list(ROLES.map((r) => role(set, r)))),
    [`GET ${p}/permissions`]: ok(data(PERMISSIONS)),
  };
}

export function generateAccess(): void {
  both("users-roles", (set) => scenario(set));
}
