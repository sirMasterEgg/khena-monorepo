import { describe, expect, it } from "bun:test";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api";

function json(body: unknown) {
  return JSON.stringify(body);
}

async function call(app: ReturnType<typeof createApp>, path: string, init?: RequestInit) {
  const res = await app.handle(new Request(`${BASE}${path}`, init));
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : null };
}

describe("GET /api/admin/auth/me", () => {
  it("tanpa sesi → 401 envelope", async () => {
    const app = createApp(createTestContainer());
    const { res, body } = await call(app, "/admin/auth/me");
    expect(res.status).toBe(401);
    expect(body).toEqual({
      error: { code: "UNAUTHORIZED", message: "unauthorized", details: null },
    });
  });

  it("dengan sesi → 200 MeDto berisi permission role", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["product.read", "order.read"]);
    const { res, body } = await call(app, "/admin/auth/me", { headers: session.read });
    expect(res.status).toBe(200);
    expect(body).toEqual({
      data: {
        id: session.admin.id,
        name: "Admin Uji",
        email: session.admin.email,
        role: { id: session.role.id, name: session.role.name },
        permissions: ["order.read", "product.read"],
      },
    });
  });

  it("sesi valid tapi administrator sudah dihapus → 401", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, []);
    session.admin.deletedBy = "admin:x";
    expect((await call(app, "/admin/auth/me", { headers: session.read })).res.status).toBe(401);
  });
});

describe("GET /api/admin/auth/csrf", () => {
  it("tanpa sesi → 401", async () => {
    const app = createApp(createTestContainer());
    expect((await call(app, "/admin/auth/csrf")).res.status).toBe(401);
  });

  it("dengan sesi → token di body dan cookie httpOnly khena-admin.csrf", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, []);
    const { res, body } = await call(app, "/admin/auth/csrf", { headers: session.read });
    expect(res.status).toBe(200);
    expect(body.data.csrfToken).toBe(`csrf-for-${session.sessionId}`);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`khena-admin.csrf=${body.data.csrfToken}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/api/admin");
    expect(cookie).not.toContain("Secure");
  });

  it("menambahkan Secure kalau COOKIE_SECURE=true", async () => {
    const container = createTestContainer({
      config: { auth: { ...createTestContainer().config.auth, cookieSecure: true } },
    });
    const app = createApp(container);
    const session = signInAdmin(container, []);
    const { res } = await call(app, "/admin/auth/csrf", { headers: session.read });
    expect(res.headers.get("set-cookie")).toContain("Secure");
  });

  it("memakai SameSite=None dan Secure kalau COOKIE_SAME_SITE=none", async () => {
    const container = createTestContainer({
      config: {
        auth: {
          ...createTestContainer().config.auth,
          cookieSecure: true,
          cookieSameSite: "none",
        },
      },
    });
    const app = createApp(container);
    const session = signInAdmin(container, []);
    const { res } = await call(app, "/admin/auth/csrf", { headers: session.read });
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("SameSite=None");
    expect(cookie).toContain("Secure");
  });
});

describe("RBAC dan CSRF pada route admin", () => {
  it("tanpa permission → 403 forbidden", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["product.read"]);
    const { res, body } = await call(app, "/admin/roles", { headers: session.read });
    expect(res.status).toBe(403);
    expect(body.error).toEqual({ code: "FORBIDDEN", message: "forbidden", details: null });
  });

  it("tanpa sesi → 401", async () => {
    const app = createApp(createTestContainer());
    expect((await call(app, "/admin/roles")).res.status).toBe(401);
    expect((await call(app, "/admin/administrators")).res.status).toBe(401);
    expect((await call(app, "/admin/permissions")).res.status).toBe(401);
  });

  const newRole = { name: "Staf", description: null, permissions: ["product.read"] };

  it("mutasi tanpa X-CSRF-Token → 403 invalid csrf token", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["role.create"]);
    const { res, body } = await call(app, "/admin/roles", {
      method: "POST",
      headers: { cookie: session.write.cookie, "content-type": "application/json" },
      body: json(newRole),
    });
    expect(res.status).toBe(403);
    expect(body.error.message).toBe("invalid csrf token");
  });

  it("header berbeda dari cookie → 403", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["role.create"]);
    const { res } = await call(app, "/admin/roles", {
      method: "POST",
      headers: { ...session.write, "x-csrf-token": "token-lain" },
      body: json(newRole),
    });
    expect(res.status).toBe(403);
  });

  it("token milik sesi lain → 403 walau header dan cookie sama", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["role.create"]);
    const foreign = container.fakes.csrf.issue("sesi-orang-lain");
    const { res, body } = await call(app, "/admin/roles", {
      method: "POST",
      headers: {
        cookie: `khena-admin.session_token=dummy; khena-admin.csrf=${foreign}`,
        "x-csrf-token": foreign,
        "content-type": "application/json",
      },
      body: json(newRole),
    });
    expect(res.status).toBe(403);
    expect(body.error.message).toBe("invalid csrf token");
    expect(session.sessionId).not.toBe("sesi-orang-lain");
  });

  it("token valid → lolos dan actor audit = admin:<administrators.id>", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["role.create"]);
    const { res, body } = await call(app, "/admin/roles", {
      method: "POST",
      headers: session.write,
      body: json(newRole),
    });
    expect(res.status).toBe(201);
    expect(body.data).toMatchObject({
      name: "Staf",
      permissions: ["product.read"],
      createdBy: `admin:${session.admin.id}`,
    });
    const action = container.logger
      .entries("action")
      .find((e) => e.fields.action === "access.role.create");
    expect(action?.fields).toMatchObject({
      actor: `admin:${session.admin.id}`,
      outcome: "success",
      entityId: body.data.id,
    });
  });

  it("CSRF juga wajib untuk PATCH dan DELETE", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["role.update", "role.delete"]);
    const id = crypto.randomUUID();
    const headers = { cookie: session.write.cookie, "content-type": "application/json" };
    expect(
      (
        await call(app, `/admin/roles/${id}`, {
          method: "PATCH",
          headers,
          body: json({ name: "Baru" }),
        })
      ).res.status,
    ).toBe(403);
    expect((await call(app, `/admin/roles/${id}`, { method: "DELETE", headers })).res.status).toBe(
      403,
    );
  });

  it("validasi body: PATCH kosong dan email salah → 422 VALIDATION_ERROR", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["role.update", "administrator.create"]);
    const id = crypto.randomUUID();
    const empty = await call(app, `/admin/roles/${id}`, {
      method: "PATCH",
      headers: session.write,
      body: json({}),
    });
    expect(empty.res.status).toBe(422);
    expect(empty.body.error.code).toBe("VALIDATION_ERROR");
    const badEmail = await call(app, "/admin/administrators", {
      method: "POST",
      headers: session.write,
      body: json({
        name: "Budi",
        email: "bukan-email",
        password: "rahasia123",
        roleId: crypto.randomUUID(),
      }),
    });
    expect(badEmail.res.status).toBe(422);
    const badId = await call(app, "/admin/roles/bukan-uuid", { headers: session.read });
    expect([403, 422]).toContain(badId.res.status);
  });

  it("DomainError dari use case → status sesuai (404 role tidak ada, 400 role sistem)", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["role.read", "role.update"]);
    const missing = await call(app, `/admin/roles/${crypto.randomUUID()}`, {
      headers: session.read,
    });
    expect(missing.res.status).toBe(404);
    expect(missing.body.error).toEqual({
      code: "NOT_FOUND",
      message: "role not found",
      details: null,
    });

    const owner = container.fakes.access.roles.seed({ name: "Owner", isSystem: true });
    const system = await call(app, `/admin/roles/${owner.id}`, {
      method: "PATCH",
      headers: session.write,
      body: json({ name: "Lain" }),
    });
    expect(system.res.status).toBe(400);
    expect(system.body.error.message).toBe("system role cannot be modified");
  });

  it("alur administrator: buat (201), ambil, list dengan meta, hapus diri sendiri ditolak", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, [
      "administrator.create",
      "administrator.read",
      "administrator.delete",
    ]);
    const created = await call(app, "/admin/administrators", {
      method: "POST",
      headers: session.write,
      body: json({
        name: "Budi",
        email: "Budi@Khena.local",
        password: "rahasia123",
        roleId: session.role.id,
      }),
    });
    expect(created.res.status).toBe(201);
    expect(created.body.data.email).toBe("budi@khena.local");
    expect(JSON.stringify(created.body)).not.toContain("rahasia123");

    const one = await call(app, `/admin/administrators/${created.body.data.id}`, {
      headers: session.read,
    });
    expect(one.body.data.id).toBe(created.body.data.id);

    const list = await call(app, "/admin/administrators?limit=1&search=khena", {
      headers: session.read,
    });
    expect(list.res.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });

    const self = await call(app, `/admin/administrators/${session.admin.id}`, {
      method: "DELETE",
      headers: session.write,
    });
    expect(self.res.status).toBe(400);
    expect(self.body.error.message).toBe("cannot delete your own account");

    const other = await call(app, `/admin/administrators/${created.body.data.id}`, {
      method: "DELETE",
      headers: session.write,
    });
    expect(other.body).toEqual({ data: { id: created.body.data.id } });
  });

  it("GET /api/admin/permissions mengembalikan list envelope", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, ["permission.read"]);
    const { res, body } = await call(app, "/admin/permissions?limit=2", { headers: session.read });
    expect(res.status).toBe(200);
    expect(body.data).toHaveLength(2);
    expect(body.meta.limit).toBe(2);
    expect(Object.keys(body.data[0]).sort()).toEqual(["action", "code", "module"]);
  });
});

describe("PATCH /api/admin/profile", () => {
  const patchProfile = (headers: Record<string, string>, body: unknown) => ({
    method: "PATCH",
    headers,
    body: json(body),
  });

  it("admin tanpa permission apa pun boleh mengubah namanya sendiri", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, []);
    const { res, body } = await call(
      app,
      "/admin/profile",
      patchProfile(session.write, { name: "Nama Baru" }),
    );
    expect(res.status).toBe(200);
    expect(body).toEqual({
      data: {
        id: session.admin.id,
        name: "Nama Baru",
        email: session.admin.email,
        role: { id: session.role.id, name: session.role.name },
        permissions: [],
      },
    });
    expect(session.admin).toMatchObject({
      name: "Nama Baru",
      updatedBy: `admin:${session.admin.id}`,
    });
    const login = container.fakes.access.store.logins.find(
      (l) => l.id === session.admin.authUserId,
    );
    expect(login?.name).toBe("Nama Baru");
    const action = container.logger
      .entries("action")
      .find((e) => e.fields.action === "access.profile.update");
    expect(action?.fields).toMatchObject({
      actor: `admin:${session.admin.id}`,
      outcome: "success",
      entityId: session.admin.id,
    });
  });

  it("tanpa sesi → 401", async () => {
    const app = createApp(createTestContainer());
    const { res } = await call(
      app,
      "/admin/profile",
      patchProfile({ "content-type": "application/json" }, { name: "Nama Baru" }),
    );
    expect(res.status).toBe(401);
  });

  it("tanpa X-CSRF-Token → 403 invalid csrf token", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, []);
    const { res, body } = await call(
      app,
      "/admin/profile",
      patchProfile(
        { cookie: session.write.cookie, "content-type": "application/json" },
        { name: "Nama Baru" },
      ),
    );
    expect(res.status).toBe(403);
    expect(body.error.message).toBe("invalid csrf token");
    expect(session.admin.name).toBe("Admin Uji");
  });

  it("nama kosong → 422 VALIDATION_ERROR", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, []);
    const { res, body } = await call(
      app,
      "/admin/profile",
      patchProfile(session.write, { name: "" }),
    );
    expect(res.status).toBe(422);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(session.admin.name).toBe("Admin Uji");
  });

  it("email, roleId, dan administratorId di body diabaikan", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, []);
    const owner = container.fakes.access.roles.seed({ name: "Owner", isSystem: true });
    const other = container.fakes.access.administrators.seed({
      name: "Lain",
      email: "lain@khena.local",
      roleId: owner.id,
    });
    const email = session.admin.email;
    const { res } = await call(
      app,
      "/admin/profile",
      patchProfile(session.write, {
        name: "Nama Baru",
        email: "baru@khena.local",
        roleId: owner.id,
        administratorId: other.id,
      }),
    );
    expect(res.status).toBe(200);
    expect(session.admin).toMatchObject({ name: "Nama Baru", email, roleId: session.role.id });
    expect(other.name).toBe("Lain");
  });
});

describe("handler better-auth", () => {
  it("/api/auth/* diteruskan ke handler user dan /api/admin/auth/* ke handler admin", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const user = await call(app, "/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(user.body).toEqual({ handler: "user" });
    const admin = await call(app, "/admin/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(admin.body).toEqual({ handler: "admin" });
    expect(container.fakes.handlers.user.calls.map((r) => new URL(r.url).pathname)).toEqual([
      "/api/auth/sign-in/email",
    ]);
    expect(container.fakes.handlers.admin.calls.map((r) => new URL(r.url).pathname)).toEqual([
      "/api/admin/auth/sign-in/email",
    ]);
  });

  it("GET /api/admin/auth/me dan /csrf TIDAK diteruskan ke handler admin", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, []);
    await call(app, "/admin/auth/me", { headers: session.read });
    await call(app, "/admin/auth/csrf", { headers: session.read });
    expect(container.fakes.handlers.admin.calls).toHaveLength(0);
  });

  it("body request diteruskan utuh ke handler (parse none)", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    await call(app, "/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: json({ email: "a@b.c" }),
    });
    const forwarded = container.fakes.handlers.user.calls[0];
    expect(await forwarded?.json()).toEqual({ email: "a@b.c" });
  });

  it("path tak dikenal di /api tetap 404 envelope, bukan 404 better-auth", async () => {
    const app = createApp(createTestContainer());
    const { res, body } = await call(app, "/tidak-ada");
    expect(res.status).toBe(404);
    expect(body.error.code).toBe("NOT_FOUND");
  });

  it("mencatat action auth.admin.sign_in_email dengan outcome sesuai response handler", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    container.fakes.handlers.admin.response = () =>
      Response.json({ token: "rahasia-token", user: { id: "login-1" } });
    await call(app, "/admin/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: json({ email: "a@b.c", password: "rahasia123" }),
    });

    container.fakes.handlers.admin.response = () =>
      Response.json(
        { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" },
        { status: 401 },
      );
    await call(app, "/admin/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: json({ email: "a@b.c", password: "salah12345" }),
    });

    const actions = container.logger
      .entries("action")
      .filter((e) => e.fields.action === "auth.admin.sign_in_email");
    expect(
      actions.map((e) => [e.level, e.fields.outcome, e.fields.errorCode, e.fields.entityId]),
    ).toEqual([
      ["info", "success", undefined, "login-1"],
      ["warn", "failure", "INVALID_EMAIL_OR_PASSWORD", undefined],
    ]);
    expect(JSON.stringify(container.logger.logged)).not.toContain("rahasia");
    expect(JSON.stringify(container.logger.logged)).not.toContain("salah12345");
  });

  it("tidak mencatat action untuk /get-session, dan memakai nama auth.user.* untuk user", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    await call(app, "/auth/get-session");
    await call(app, "/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    const names = container.logger.entries("action").map((e) => e.fields.action);
    expect(names).toEqual(["auth.user.sign_up_email"]);
  });

  it("sign-out admin mencatat actor admin yang sedang login", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, []);
    await call(app, "/admin/auth/sign-out", { method: "POST", headers: session.write, body: "{}" });
    const [entry] = container.logger.entries("action");
    expect(entry?.fields).toMatchObject({
      action: "auth.admin.sign_out",
      actor: `admin:${session.admin.id}`,
    });
  });
});

describe("actor POST /api/logs", () => {
  const entry = { level: "info", event: "page.view", path: "/", timestamp: "2026-01-01T00:00:00Z" };
  const post = (source: string) => ({
    method: "POST",
    headers: { "content-type": "application/json", cookie: "x=y" },
    body: json({ source, entries: [entry] }),
  });

  it("source webadmin dengan sesi admin → actor admin:<id>", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const session = signInAdmin(container, []);
    await call(app, "/logs", post("webadmin"));
    expect(container.logger.entries("client")[0]?.fields.actor).toBe(`admin:${session.admin.id}`);
  });

  it("source webclient dengan sesi user → actor user:<id>", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    container.fakes.userSession.session = {
      sessionId: "s",
      userId: "u-9",
      name: "N",
      email: "e@x.com",
      phone: "081234567890",
    };
    await call(app, "/logs", post("webclient"));
    expect(container.logger.entries("client")[0]?.fields.actor).toBe("user:u-9");
  });

  it("sesi admin tidak dipakai untuk source webclient, dan tanpa sesi tetap anonymous", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    signInAdmin(container, []);
    await call(app, "/logs", post("webclient"));
    expect(container.logger.entries("client")[0]?.fields.actor).toBe("anonymous");
  });
});
