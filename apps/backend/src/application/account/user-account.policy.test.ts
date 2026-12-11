import { describe, expect, it } from "bun:test";
import { BusinessRuleError, ConflictError } from "../../domain/shared/errors";
import { UserAccountPolicy } from "./user-account.policy";

function setup(takenPhones: string[] = []) {
  const calls: { phone: string; exceptUserId?: string }[] = [];
  const policy = new UserAccountPolicy({
    accounts: {
      findByIds: async () => [],
      isPhoneTaken: async (phone, exceptUserId) => {
        calls.push({ phone, exceptUserId });
        return takenPhones.includes(phone);
      },
    },
  });
  return { policy, calls };
}

const valid = {
  name: "  Budi  ",
  email: " Budi@Example.COM ",
  password: "abcd1234",
  phone: "0812-3456 7890",
};

describe("UserAccountPolicy.validateSignUp", () => {
  it("mengembalikan name, email, dan phone yang sudah dinormalisasi", async () => {
    const { policy } = setup();
    expect(await policy.validateSignUp(valid)).toEqual({
      name: "Budi",
      email: "budi@example.com",
      phone: "081234567890",
    });
  });

  const invalid: [string, Record<string, unknown>, string][] = [
    ["nama tidak valid", { ...valid, name: "x" }, "invalid name"],
    ["nama bukan string", { ...valid, name: 5 }, "invalid name"],
    ["email tidak valid", { ...valid, email: "bukan-email" }, "invalid email"],
    ["email tidak ada", { ...valid, email: undefined }, "invalid email"],
    [
      "password tanpa angka",
      { ...valid, password: "abcdefgh" },
      "password must be 8-128 characters and contain letters and numbers",
    ],
    [
      "password terlalu pendek",
      { ...valid, password: "a1" },
      "password must be 8-128 characters and contain letters and numbers",
    ],
    ["telepon tidak valid", { ...valid, phone: "123" }, "invalid phone"],
    ["telepon tidak ada", { ...valid, phone: undefined }, "invalid phone"],
  ];
  for (const [label, body, message] of invalid) {
    it(`menolak ${label}`, async () => {
      const { policy } = setup();
      const error = await policy.validateSignUp(body).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BusinessRuleError);
      expect((error as Error).message).toBe(message);
    });
  }

  it("menolak body yang bukan objek", async () => {
    const { policy } = setup();
    await expect(policy.validateSignUp(null)).rejects.toThrow("invalid name");
  });

  it("menolak telepon yang sudah dipakai dengan ConflictError", async () => {
    const { policy } = setup(["081234567890"]);
    const error = await policy.validateSignUp(valid).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("phone already exists");
  });
});

describe("UserAccountPolicy.validateProfileUpdate", () => {
  it("menormalisasi name dan phone, dan mengecualikan user itu sendiri saat cek telepon", async () => {
    const { policy, calls } = setup();
    expect(
      await policy.validateProfileUpdate({ name: " Ani ", phone: "0812 000 111 22" }, "u-1"),
    ).toEqual({
      name: "Ani",
      phone: "081200011122",
    });
    expect(calls).toEqual([{ phone: "081200011122", exceptUserId: "u-1" }]);
  });

  it("hanya memproses field yang dikirim", async () => {
    const { policy, calls } = setup();
    expect(await policy.validateProfileUpdate({ name: "Ani" }, "u-1")).toEqual({ name: "Ani" });
    expect(calls).toHaveLength(0);
  });

  it("menolak field selain name dan phone", async () => {
    const { policy } = setup();
    const error = await policy
      .validateProfileUpdate({ name: "Ani", email: "x@y.com" }, "u-1")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("only name and phone can be updated");
  });

  it("menolak nama dan telepon yang tidak valid", async () => {
    const { policy } = setup();
    await expect(policy.validateProfileUpdate({ name: "x" }, "u-1")).rejects.toThrow(
      "invalid name",
    );
    await expect(policy.validateProfileUpdate({ phone: "1" }, "u-1")).rejects.toThrow(
      "invalid phone",
    );
  });

  it("menolak telepon yang dipakai user lain", async () => {
    const { policy } = setup(["081200000000"]);
    const error = await policy
      .validateProfileUpdate({ phone: "081200000000" }, "u-1")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
  });
});

describe("UserAccountPolicy.validateNewPassword", () => {
  it("menerima password 8-128 karakter berisi huruf dan angka", () => {
    const { policy } = setup();
    expect(() => policy.validateNewPassword("abcd1234")).not.toThrow();
  });

  it.each(["abcdefgh", "12345678", "ab12", "", null, 12345678])("menolak %p", (value) => {
    const { policy } = setup();
    expect(() => policy.validateNewPassword(value)).toThrow(BusinessRuleError);
  });
});
