import { describe, expect, it } from "bun:test";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api/admin/media";

async function call(app: ReturnType<typeof createApp>, path: string, init?: RequestInit) {
  const res = await app.handle(new Request(`${BASE}${path}`, init));
  const text = await res.text();
  const json = res.headers.get("content-type")?.includes("json") && text ? JSON.parse(text) : null;
  return { res, body: json, text };
}

describe("media library (admin)", () => {
  it("alur: buat folder, upload langsung, browse path, download, hapus", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, [
      "media.create",
      "media.read",
      "media.update",
      "media.delete",
    ]);
    const { "content-type": _json, ...multipartHeaders } = s.write;

    const folder = await call(app, "/folder", {
      method: "POST",
      headers: s.write,
      body: JSON.stringify({ name: "products" }),
    });
    expect(folder.res.status).toBe(201);
    expect(folder.body.data.path).toBe("/products");

    const form = new FormData();
    form.set(
      "file",
      new File([new Uint8Array([0x89, 1, 2, 3])], "sofa.png", { type: "image/png" }),
    );
    form.set("path", "/products");
    const uploaded = await call(app, "/upload-direct", {
      method: "POST",
      headers: multipartHeaders,
      body: form,
    });
    expect(uploaded.res.status).toBe(201);
    expect(uploaded.body.data).toMatchObject({
      name: "sofa.png",
      type: "image",
      path: "/products",
      status: "ready",
    });
    expect(uploaded.body.data.url).toStartWith("http://storage.test/media/");

    const browse = await call(app, "/products", { headers: s.read });
    expect(browse.body.data.files).toHaveLength(1);
    expect(browse.body.data.breadcrumb).toEqual([
      { id: folder.body.data.id, name: "products", path: "/products" },
    ]);
    expect(browse.body.meta.total).toBe(1);
    expect((await call(app, "/", { headers: s.read })).body.data.folders).toHaveLength(1);

    const id = uploaded.body.data.id;
    const download = await call(app, `/files/${id}/download`, { headers: s.read });
    expect(download.res.headers.get("content-type")).toBe("image/png");
    expect(download.res.headers.get("content-disposition")).toContain("sofa.png");

    const removed = await call(app, `/files/${id}`, { method: "DELETE", headers: s.write });
    expect(removed.body).toEqual({ data: { id } });
  });

  it("tanpa permission → 403; folder tidak ada → 404; tipe tidak didukung → 415", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const noPerm = signInAdmin(container, ["category.read"]);
    expect((await call(app, "/", { headers: noPerm.read })).res.status).toBe(403);

    const s = signInAdmin(container, ["media.create", "media.read"]);
    expect((await call(app, "/tidak-ada", { headers: s.read })).res.status).toBe(404);
    const { "content-type": _json, ...multipartHeaders } = s.write;
    const form = new FormData();
    form.set("file", new File([new Uint8Array([1, 2])], "x.bin", { type: "image/png" }));
    expect(
      (await call(app, "/upload-direct", { method: "POST", headers: multipartHeaders, body: form }))
        .res.status,
    ).toBe(415);
  });
});
