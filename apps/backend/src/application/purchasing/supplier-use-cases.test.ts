import { describe, expect, it } from "bun:test";
import { InMemoryCatalogStore } from "../../../tests/fakes/in-memory-catalog-store";
import { InMemoryPurchaseOrderRepository } from "../../../tests/fakes/in-memory-purchase-order.repository";
import { InMemorySupplierRepository } from "../../../tests/fakes/in-memory-supplier.repository";
import { adminCtx } from "../../../tests/helpers/contexts";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import {
  CreateSupplierUseCase,
  DeleteSupplierUseCase,
  GetSupplierUseCase,
  ListSuppliersUseCase,
  UpdateSupplierUseCase,
} from "./supplier-use-cases";

function setup() {
  const suppliers = new InMemorySupplierRepository();
  const purchaseOrders = new InMemoryPurchaseOrderRepository(new InMemoryCatalogStore(), suppliers);
  let n = 0;
  const ids = { next: () => `sup-new-${++n}` };
  return {
    suppliers,
    purchaseOrders,
    create: new CreateSupplierUseCase({ suppliers, ids }),
    list: new ListSuppliersUseCase({ suppliers }),
    get: new GetSupplierUseCase({ suppliers }),
    update: new UpdateSupplierUseCase({ suppliers }),
    remove: new DeleteSupplierUseCase({ suppliers, purchaseOrders }),
  };
}

describe("CreateSupplierUseCase", () => {
  it("menyimpan supplier dengan email lowercase, teks kosong jadi null, dan actor", async () => {
    const s = setup();
    const created = await s.create.execute(
      { name: "  CV Kayu Jati ", email: " Sales@Kayu.ID ", phone: "", contactPerson: "Budi" },
      adminCtx("a-1"),
    );
    expect(created).toMatchObject({
      id: "sup-new-1",
      name: "CV Kayu Jati",
      email: "sales@kayu.id",
      phone: null,
      contactPerson: "Budi",
      note: null,
      createdBy: "admin:a-1",
      updatedBy: "admin:a-1",
    });
  });

  it("menolak nama yang sudah dipakai tanpa membedakan huruf besar/kecil", async () => {
    const s = setup();
    s.suppliers.seed({ name: "CV Kayu Jati" });
    await expect(s.create.execute({ name: "cv kayu jati" }, adminCtx())).rejects.toBeInstanceOf(
      ConflictError,
    );
  });
});

describe("List/Get/Update/DeleteSupplierUseCase", () => {
  it("list mencari di nama, kontak, email, dan telepon", async () => {
    const s = setup();
    s.suppliers.seed({ name: "Alpha", email: "a@x.id" });
    s.suppliers.seed({ name: "Beta", contactPerson: "Siti" });
    expect((await s.list.execute({ page: 1, limit: 20 })).total).toBe(2);
    const found = await s.list.execute({ page: 1, limit: 20, search: "siti" });
    expect(found.items.map((i) => i.name)).toEqual(["Beta"]);
  });

  it("get 404 untuk id tidak ada atau sudah dihapus", async () => {
    const s = setup();
    const row = s.suppliers.seed({ name: "Alpha" });
    expect((await s.get.execute({ id: row.id })).name).toBe("Alpha");
    await s.remove.execute({ id: row.id }, adminCtx());
    await expect(s.get.execute({ id: row.id })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("update mengubah sebagian field, boleh mengosongkan dengan null, menolak nama bentrok", async () => {
    const s = setup();
    const a = s.suppliers.seed({ name: "Alpha", phone: "08123456789", note: "x" });
    s.suppliers.seed({ name: "Beta" });
    const updated = await s.update.execute(
      { id: a.id, phone: null, note: "  baru ", email: "A@B.ID" },
      adminCtx("a-2"),
    );
    expect(updated).toMatchObject({
      name: "Alpha",
      phone: null,
      note: "baru",
      email: "a@b.id",
      updatedBy: "admin:a-2",
    });
    await expect(s.update.execute({ id: a.id, name: "beta" }, adminCtx())).rejects.toBeInstanceOf(
      ConflictError,
    );
    // Nama sendiri (beda kapitalisasi) boleh.
    expect((await s.update.execute({ id: a.id, name: "ALPHA" }, adminCtx())).name).toBe("ALPHA");
    await expect(s.update.execute({ id: "nope", name: "x" }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("delete soft delete dengan actor, 404 kalau tidak ada", async () => {
    const s = setup();
    const row = s.suppliers.seed({ name: "Alpha" });
    expect(await s.remove.execute({ id: row.id }, adminCtx("a-3"))).toEqual({ id: row.id });
    expect(s.suppliers.rows[0]?.deletedBy).toBe("admin:a-3");
    await expect(s.remove.execute({ id: row.id }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});
