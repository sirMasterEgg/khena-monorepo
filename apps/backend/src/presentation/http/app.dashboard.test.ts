import { describe, expect, it } from "bun:test";
import type { PermissionCode } from "@khena/shared";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

interface Json {
  data?: Record<string, unknown>;
  error?: { code: string; message: string };
}

function setup(permissions: PermissionCode[]) {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, permissions);
  const get = async (path: string) => {
    const res = await app.handle(
      new Request(`http://localhost/api${path}`, { headers: admin.read }),
    );
    return { res, body: (await res.json()) as Json };
  };
  return { get, container, app };
}

describe("GET /api/admin/dashboard", () => {
  it("200 dengan bentuk lengkap dan default 30 hari berakhir hari ini", async () => {
    const { get } = setup(["dashboard.read"]);
    const { res, body } = await get("/admin/dashboard");
    expect(res.status).toBe(200);
    expect(body.data?.period).toEqual({
      startDate: "2026-11-10",
      endDate: "2026-12-09",
      groupBy: "day",
    });
    expect(body.data?.salesOverview).toHaveLength(30);
    expect(Object.keys(body.data?.pendingTasks ?? {}).sort()).toEqual([
      "draftProducts",
      "lowStockProducts",
      "orderAwaitingFulfillment",
      "outOfStockProducts",
      "unreadMessages",
    ]);
  });

  it("menerima start_date, end_date, dan group_by (snake_case)", async () => {
    const { get } = setup(["dashboard.read"]);
    const year = await get(
      "/admin/dashboard?start_date=2026-01-01&end_date=2026-12-31&group_by=month",
    );
    expect(year.body.data?.period).toMatchObject({ groupBy: "month" });
    expect(year.body.data?.salesOverview).toHaveLength(12);
    const custom = await get(
      "/admin/dashboard?start_date=2026-12-01&end_date=2026-12-20&group_by=week",
    );
    expect(custom.res.status).toBe(200);
    expect(custom.body.data?.salesOverview).toHaveLength(3);
  });

  it("422 untuk group_by/format tanggal tidak valid, 400 untuk rentang terbalik", async () => {
    const { get } = setup(["dashboard.read"]);
    expect((await get("/admin/dashboard?group_by=hour")).res.status).toBe(422);
    expect((await get("/admin/dashboard?start_date=01-12-2026")).res.status).toBe(422);
    const reversed = await get("/admin/dashboard?start_date=2026-12-10&end_date=2026-12-01");
    expect(reversed.res.status).toBe(400);
    expect(reversed.body.error?.code).toBe("BAD_REQUEST");
  });

  it("403 tanpa permission dashboard.read dan 401 tanpa sesi", async () => {
    const forbidden = setup(["page.read"]);
    const denied = await forbidden.get("/admin/dashboard");
    expect(denied.res.status).toBe(403);
    expect(denied.body.error?.code).toBe("FORBIDDEN");

    const anon = createApp(createTestContainer());
    const res = await anon.handle(new Request("http://localhost/api/admin/dashboard"));
    expect(res.status).toBe(401);
  });
});

describe("GET /api/admin/dashboard/pending", () => {
  it("200 dengan lima bucket {total, items}", async () => {
    const { get } = setup(["dashboard.read"]);
    const { res, body } = await get("/admin/dashboard/pending");
    expect(res.status).toBe(200);
    expect(Object.keys(body.data ?? {}).sort()).toEqual([
      "draftProducts",
      "lowStockProducts",
      "orderAwaitingAction",
      "outOfStockProducts",
      "unreadMessages",
    ]);
  });

  it("limit di luar 1-50 ditolak 422 dan tanpa permission 403", async () => {
    const { get } = setup(["dashboard.read"]);
    expect((await get("/admin/dashboard/pending?limit=0")).res.status).toBe(422);
    expect((await get("/admin/dashboard/pending?limit=51")).res.status).toBe(422);
    expect((await get("/admin/dashboard/pending?limit=10")).res.status).toBe(200);
    const forbidden = setup([]);
    expect((await forbidden.get("/admin/dashboard/pending")).res.status).toBe(403);
  });
});
