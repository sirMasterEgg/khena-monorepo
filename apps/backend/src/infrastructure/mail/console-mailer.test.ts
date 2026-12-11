import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { ConsoleMailer } from "./console-mailer";

let printed: ReturnType<typeof spyOn<typeof console, "info">>;

beforeEach(() => {
  printed = spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  printed.mockRestore();
});

describe("ConsoleMailer", () => {
  it("mencetak From, To, Subject, dan teks, tanpa html", async () => {
    await new ConsoleMailer("Khena <no-reply@khena.test>").send({
      to: "budi@example.com",
      subject: "Reset your Khena password",
      text: "Open this link: http://localhost:5000/reset",
      html: "<p>jangan dicetak</p>",
    });

    expect(printed).toHaveBeenCalledTimes(1);
    const output = String(printed.mock.calls[0]?.[0]);
    expect(output).toContain("From: Khena <no-reply@khena.test>");
    expect(output).toContain("To: budi@example.com");
    expect(output).toContain("Subject: Reset your Khena password");
    expect(output).toContain("Open this link: http://localhost:5000/reset");
    expect(output).not.toContain("jangan dicetak");
  });
});
