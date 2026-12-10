import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OutboxFileMailer } from "./outbox-file-mailer";

let dir = "";

afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
});

describe("OutboxFileMailer", () => {
  it("menulis satu file JSON per email, membuat folder bila belum ada", async () => {
    dir = join(await mkdtemp(join(tmpdir(), "khena-outbox-")), "nested");
    let counter = 0;
    const mailer = new OutboxFileMailer({
      dir,
      from: "Khena <no-reply@khena.test>",
      nextId: () => `id${++counter}`,
      now: () => new Date("2026-12-10T01:02:03.456Z"),
    });
    await mailer.send({ to: "a@example.com", subject: "Halo", text: "isi satu" });
    await mailer.send({
      to: "b@example.com",
      subject: "Halo",
      text: "isi dua",
      html: "<p>dua</p>",
    });

    const files = (await readdir(dir)).sort();
    expect(files).toEqual([
      "2026-12-10T01-02-03-456Z-id1.json",
      "2026-12-10T01-02-03-456Z-id2.json",
    ]);
    const second = JSON.parse(await readFile(join(dir, files[1] ?? ""), "utf8"));
    expect(second).toEqual({
      from: "Khena <no-reply@khena.test>",
      to: "b@example.com",
      subject: "Halo",
      text: "isi dua",
      html: "<p>dua</p>",
    });
  });
});
