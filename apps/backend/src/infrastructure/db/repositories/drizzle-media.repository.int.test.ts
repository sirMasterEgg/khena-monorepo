import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

const folder = (name: string, parentId: string | null, path: string) => ({
  id: Bun.randomUUIDv7(),
  name,
  parentId,
  path,
});

describe("folder dan media (DB)", () => {
  it("rename folder lewat UoW memperbarui path turunan; media ikut folder", async () => {
    const root = `/int-${unique()}`;
    const a = await ctx.repos.folders.create(folder(root.slice(1), null, root), ctx.actor);
    const b = await ctx.repos.folders.create(folder("sofa", a.id, `${root}/sofa`), ctx.actor);
    const file = await ctx.repos.media.create(
      {
        id: Bun.randomUUIDv7(),
        folderId: b.id,
        name: "a.png",
        originalName: "a.png",
        type: "image",
        mimeType: "image/png",
        extension: "png",
        sizeBytes: 12,
        objectKey: `media/test/${unique()}.png`,
        width: null,
        height: null,
        altText: null,
        status: "ready",
        uploadId: null,
      },
      ctx.actor,
    );
    const renamed = `${root}-baru`;
    await ctx.uow.run(async (repos) => {
      await repos.folders.update(a.id, { name: renamed.slice(1), path: renamed }, ctx.actor);
      await repos.folders.rewriteDescendantPaths(root, renamed, ctx.actor);
    });
    expect((await ctx.repos.folders.findByPath(`${renamed}/sofa`))?.id).toBe(b.id);
    expect(await ctx.repos.folders.findByPath(`${root}/sofa`)).toBeNull();
    expect((await ctx.repos.media.findById(file.id))?.folderPath).toBe(`${renamed}/sofa`);
  });

  it("nama folder unik dalam parent (termasuk root) dan boleh dipakai lagi setelah soft delete", async () => {
    const name = `int-${unique()}`;
    const first = await ctx.repos.folders.create(folder(name, null, `/${name}`), ctx.actor);
    const duplicate = await ctx.repos.folders
      .create(folder(name, null, `/${name}-lain`), ctx.actor)
      .catch((error: unknown) => error);
    expect(duplicate).toBeInstanceOf(Error);
    await ctx.repos.folders.softDeleteMany([first.id], ctx.actor);
    const again = await ctx.repos.folders.create(folder(name, null, `/${name}`), ctx.actor);
    expect(again.id).not.toBe(first.id);
  });

  it("list hanya menampilkan file ready di folder itu", async () => {
    const f = await ctx.repos.folders.create(
      folder(`int-${unique()}`, null, `/int-${unique()}`),
      ctx.actor,
    );
    const base = {
      folderId: f.id,
      originalName: null,
      type: "image" as const,
      mimeType: "image/png",
      extension: "png",
      sizeBytes: 1,
      width: null,
      height: null,
      altText: null,
      uploadId: null,
    };
    await ctx.repos.media.create(
      {
        ...base,
        id: Bun.randomUUIDv7(),
        name: "ready.png",
        objectKey: `m/${unique()}`,
        status: "ready",
      },
      ctx.actor,
    );
    await ctx.repos.media.create(
      {
        ...base,
        id: Bun.randomUUIDv7(),
        name: "pending.png",
        objectKey: `m/${unique()}`,
        status: "pending",
      },
      ctx.actor,
    );
    const listed = await ctx.repos.media.list({ folderId: f.id, page: 1, limit: 20 });
    expect(listed.items.map((item) => item.name)).toEqual(["ready.png"]);
  });
});
