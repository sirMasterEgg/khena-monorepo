import { describe, expect, it } from "bun:test";
import type { PermissionCode } from "@khena/shared";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

interface Json {
  data?: unknown;
  error?: { code: string; message: string };
}

function setup(permissions: PermissionCode[]) {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, permissions);
  const send = async (method: string, path: string, body?: unknown) => {
    const res = await app.handle(
      new Request(`http://localhost/api${path}`, {
        method,
        headers: method === "GET" ? admin.read : admin.write,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { res, body: (await res.json()) as Json };
  };
  return { send, container };
}

const ALL: PermissionCode[] = [
  "department.read",
  "department.create",
  "department.update",
  "department.delete",
  "employment_type.read",
  "employment_type.create",
  "employment_type.update",
  "employment_type.delete",
];

describe.each([
  ["/admin/departments", "department"],
  ["/admin/employment-types", "employment type"],
] as const)("CRUD %s", (path, label) => {
  it("POST 201, GET list, PATCH 200, DELETE 200 dalam envelope", async () => {
    const { send } = setup(ALL);
    const created = await send("POST", path, { name: "Satu" });
    expect(created.res.status).toBe(201);
    const id = (created.body.data as { id: string }).id;
    expect((await send("GET", path)).body.data).toEqual([{ id, name: "Satu" }]);
    const patched = await send("PATCH", `${path}/${id}`, { name: "Dua" });
    expect(patched.res.status).toBe(200);
    expect(patched.body.data).toEqual({ id, name: "Dua" });
    const deleted = await send("DELETE", `${path}/${id}`);
    expect(deleted.res.status).toBe(200);
    expect(deleted.body.data).toEqual({ id });
    expect((await send("GET", path)).body.data).toEqual([]);
  });

  it("409 untuk nama duplikat, 404 untuk id tidak ada, 422 untuk nama kosong", async () => {
    const { send } = setup(ALL);
    await send("POST", path, { name: "Satu" });
    const dup = await send("POST", path, { name: "satu" });
    expect(dup.res.status).toBe(409);
    expect(dup.body.error?.message).toBe(`${label} name already exists`);
    const missing = await send("PATCH", `${path}/${crypto.randomUUID()}`, { name: "X" });
    expect(missing.res.status).toBe(404);
    expect(missing.body.error?.message).toBe(`${label} not found`);
    expect((await send("POST", path, { name: "" })).res.status).toBe(422);
  });

  it("403 tanpa permission create/update/delete", async () => {
    const { send } = setup(["department.read", "employment_type.read"]);
    expect((await send("POST", path, { name: "X" })).res.status).toBe(403);
    expect((await send("PATCH", `${path}/${crypto.randomUUID()}`, { name: "X" })).res.status).toBe(
      403,
    );
    expect((await send("DELETE", `${path}/${crypto.randomUUID()}`)).res.status).toBe(403);
  });
});

describe("hapus referensi yang dipakai lowongan", () => {
  it("DELETE department yang dipakai lowongan = 409 department is in use", async () => {
    const { send } = setup([...ALL, "job.create"]);
    const dept = (await send("POST", "/admin/departments", { name: "Produksi" })).body.data as {
      id: string;
    };
    const type = (await send("POST", "/admin/employment-types", { name: "Full-time" })).body
      .data as { id: string };
    const job = await send("POST", "/admin/jobs", {
      jobTitle: "Staff",
      departmentId: dept.id,
      employmentTypeId: type.id,
      location: "Jakarta",
      status: "open",
      roleDescription: "x",
      requirements: "y",
    });
    expect(job.res.status).toBe(201);
    const blocked = await send("DELETE", `/admin/departments/${dept.id}`);
    expect(blocked.res.status).toBe(409);
    expect(blocked.body.error?.message).toBe("department is in use");
  });
});
