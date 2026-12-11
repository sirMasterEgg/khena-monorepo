import { describe, expect, it } from "bun:test";
import { fakeFetch } from "../../../tests/fakes/fake-fetch";
import type { AppConfig } from "../config/env";
import { ConsoleMailer } from "./console-mailer";
import { createMailer } from "./create-mailer";
import { MailtrapMailer } from "./mailtrap-mailer";
import { OutboxFileMailer } from "./outbox-file-mailer";
import { ResendMailer } from "./resend-mailer";

const base: AppConfig["mail"] = {
  driver: "console",
  from: "Khena <no-reply@khena.test>",
  outboxDir: "./.mail-outbox",
  timeoutMs: 10_000,
};
const deps = { nextId: () => "id", now: () => new Date("2026-12-11T00:00:00Z") };

describe("createMailer", () => {
  it("memilih kelas sesuai driver", () => {
    const create = (mail: Partial<AppConfig["mail"]>) =>
      createMailer({ mail: { ...base, ...mail } }, deps);

    expect(create({ driver: "console" })).toBeInstanceOf(ConsoleMailer);
    expect(create({ driver: "outbox" })).toBeInstanceOf(OutboxFileMailer);
    expect(create({ driver: "resend", resend: { apiKey: "k" } })).toBeInstanceOf(ResendMailer);
    expect(
      create({ driver: "mailtrap", mailtrap: { apiToken: "t", mode: "sending" } }),
    ).toBeInstanceOf(MailtrapMailer);
  });

  it("meneruskan kunci, pengirim, dan fetch ke adapter", async () => {
    const { calls, fetchFn } = fakeFetch(Response.json({ id: "email-1" }));
    await createMailer(
      { mail: { ...base, driver: "resend", resend: { apiKey: "re_kunci" } } },
      { ...deps, fetchFn },
    ).send({ to: "a@x.com", subject: "s", text: "t" });

    expect(calls[0]?.init.headers).toMatchObject({ Authorization: "Bearer re_kunci" });
    expect(JSON.parse(String(calls[0]?.init.body))).toMatchObject({ from: base.from });
  });
});
