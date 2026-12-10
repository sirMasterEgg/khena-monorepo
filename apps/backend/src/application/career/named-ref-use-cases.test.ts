import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createTestContainer } from "../../../tests/helpers/test-container";

function setup() {
  const container = createTestContainer();
  const access = container.fakes.access;
  return { uc: container.useCases.career, ...access };
}

describe("career.department.create / update / delete", () => {
  it("membuat department, memangkas nama, dan mencatat actor admin", async () => {
    const s = setup();
    const created = await s.uc.createDepartment.execute({ name: "  Produksi  " }, adminCtx());
    expect(created.name).toBe("Produksi");
    expect(s.departments.actors).toEqual(["admin:admin-1"]);
    expect(await s.uc.listDepartments.execute()).toEqual([created]);
  });

  it("menolak nama kosong (400), terlalu panjang (400), dan duplikat tanpa beda huruf (409)", async () => {
    const s = setup();
    await s.uc.createDepartment.execute({ name: "Produksi" }, adminCtx());
    await expect(s.uc.createDepartment.execute({ name: "   " }, adminCtx())).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "name is required",
    });
    await expect(
      s.uc.createDepartment.execute({ name: "x".repeat(121) }, adminCtx()),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "name is too long" });
    await expect(
      s.uc.createDepartment.execute({ name: "PRODUKSI" }, adminCtx()),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "department name already exists" });
  });

  it("mengubah nama; nama sendiri boleh sama, nama milik lain 409, id tidak ada 404", async () => {
    const s = setup();
    const a = await s.uc.createDepartment.execute({ name: "Produksi" }, adminCtx());
    const b = await s.uc.createDepartment.execute({ name: "Penjualan" }, adminCtx());
    const renamed = await s.uc.updateDepartment.execute({ id: a.id, name: "produksi" }, adminCtx());
    expect(renamed.name).toBe("produksi");
    await expect(
      s.uc.updateDepartment.execute({ id: b.id, name: "PRODUKSI" }, adminCtx()),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      s.uc.updateDepartment.execute({ id: crypto.randomUUID(), name: "X" }, adminCtx()),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "department not found" });
  });

  it("menghapus (soft) bila tidak dipakai; 409 bila masih dipakai lowongan; 404 bila tidak ada", async () => {
    const s = setup();
    const dept = await s.uc.createDepartment.execute({ name: "Produksi" }, adminCtx());
    const type = await s.uc.createEmploymentType.execute({ name: "Full-time" }, adminCtx());
    const job = await s.uc.createJob.execute(
      {
        jobTitle: "Staff",
        departmentId: dept.id,
        employmentTypeId: type.id,
        location: "Jakarta",
        status: "open",
        roleDescription: "x",
        requirements: "y",
      },
      adminCtx(),
    );
    await expect(s.uc.deleteDepartment.execute({ id: dept.id }, adminCtx())).rejects.toMatchObject({
      code: "CONFLICT",
      message: "department is in use",
    });
    await expect(
      s.uc.deleteEmploymentType.execute({ id: type.id }, adminCtx()),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "employment type is in use" });

    await s.uc.deleteJob.execute({ id: job.id }, adminCtx());
    expect(await s.uc.deleteDepartment.execute({ id: dept.id }, adminCtx())).toEqual({
      id: dept.id,
    });
    expect(s.departments.deleted).toEqual([dept.id]);
    expect(await s.uc.listDepartments.execute()).toEqual([]);
    await expect(s.uc.deleteDepartment.execute({ id: dept.id }, adminCtx())).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("career.employment_type.create / update / delete", () => {
  it("CRUD dengan pesan error bernama employment type", async () => {
    const s = setup();
    const created = await s.uc.createEmploymentType.execute({ name: "Full-time" }, adminCtx());
    await expect(
      s.uc.createEmploymentType.execute({ name: "full-time" }, adminCtx()),
    ).rejects.toMatchObject({ code: "CONFLICT", message: "employment type name already exists" });
    const updated = await s.uc.updateEmploymentType.execute(
      { id: created.id, name: "Part-time" },
      adminCtx(),
    );
    expect(updated.name).toBe("Part-time");
    await expect(
      s.uc.updateEmploymentType.execute({ id: crypto.randomUUID(), name: "X" }, adminCtx()),
    ).rejects.toMatchObject({ message: "employment type not found" });
    expect(await s.uc.deleteEmploymentType.execute({ id: created.id }, adminCtx())).toEqual({
      id: created.id,
    });
    expect(s.employmentTypes.deleted).toEqual([created.id]);
  });
});
