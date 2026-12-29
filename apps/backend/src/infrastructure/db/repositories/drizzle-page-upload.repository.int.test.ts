import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext } from "../../../../tests/helpers/int-context";

const { repos, pool, actor } = createIntegrationContext();
afterAll(() => pool.end());

describe("DrizzlePageUploadRepository", () => {
  it("pending → ready → soft delete tidak terbaca lagi", async () => {
    const id = crypto.randomUUID();
    const data = {
      id,
      objectKey: `pages/home/mainHero/${id}.png`,
      uploadId: "u".repeat(600),
      mimeType: "image/png",
      sizeBytes: 500 * 1024 * 1024,
    };
    expect(await repos.pageUploads.create(data, actor)).toMatchObject({
      status: "pending",
      createdBy: "system",
    });
    expect(await repos.pageUploads.markReady(id, 123, actor)).toMatchObject({
      status: "ready",
      sizeBytes: 123,
    });
    await repos.pageUploads.softDelete(id, actor);
    expect(await repos.pageUploads.findById(id)).toBeNull();
    const error = await repos.pageUploads.markReady(id, 1, actor).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "NOT_FOUND" });
  });
});
