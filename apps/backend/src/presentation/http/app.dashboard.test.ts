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
  it("200 dengan bentuk lengkap dan default minggu berjalan", async () => {
    const { get } = setup(["dashboard.read"]);
    const { res, body } = await get("/admin/dashboard");
    expect(res.status).toBe(200);
    expect(body.data?.period).toEqual({
      startDate: "2026-12-07",
      endDate: "2026-12-13",
      groupBy: "day",
    });
    expect(body.data?.salesOverview).toHaveLength(7);
    expect(body.data?.pendingTasks).toBeDefined();
    expect(body.data?.lowStock).toBeDefined();
  });

  it("menerima period, rentang kustom, dan groupBy", async () => {
    const { get } = setup(["dashboard.read"]);
    const year = await get("/admin/dashboard?period=year");
    expect(year.body.data?.period).toMatchObject({ groupBy: "month" });
    const custom = await get(
      "/admin/dashboard?startDate=2026-12-01&endDate=2026-12-20&groupBy=week",
    );
    expect(custom.res.status).toBe(200);
    expect(custom.body.data?.salesOverview).toHaveLength(3);
  });

  it("422 untuk period/groupBy/format tanggal tidak valid, 400 untuk rentang terbalik", async () => {
    const { get } = setup(["dashboard.read"]);
    expect((await get("/admin/dashboard?period=decade")).res.status).toBe(422);
    expect((await get("/admin/dashboard?groupBy=hour")).res.status).toBe(422);
    expect((await get("/admin/dashboard?startDate=01-12-2026&endDate=2026-12-02")).res.status).toBe(
      422,
    );
    const reversed = await get("/admin/dashboard?startDate=2026-12-10&endDate=2026-12-01");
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
  it("200 dengan enam bucket {total, items}", async () => {
    const { get } = setup(["dashboard.read"]);
    const { res, body } = await get("/admin/dashboard/pending");
    expect(res.status).toBe(200);
    expect(Object.keys(body.data ?? {}).sort()).toEqual([
      "draftProducts",
      "lowStockProducts",
      "orderAwaitingAction",
      "outOfStockProducts",
      "overdueDeliveries",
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
