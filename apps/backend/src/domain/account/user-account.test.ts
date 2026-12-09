import { describe, expect, it } from "bun:test";
import {
  isAcceptablePassword,
  isValidEmail,
  isValidName,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
} from "./user-account";

describe("normalizeEmail", () => {
  it("memangkas spasi dan mengubah ke huruf kecil", () => {
    expect(normalizeEmail("  Budi@Example.COM ")).toBe("budi@example.com");
  });
});

describe("normalizePhone", () => {
  it("membuang spasi dan tanda minus, awalan 0 dibiarkan", () => {
    expect(normalizePhone("0812 3456-7890")).toBe("081234567890");
    expect(normalizePhone("+62 812-3456")).toBe("+628123456");
  });
});

describe("isValidPhone", () => {
  it("menerima 8-15 digit dengan awalan + opsional", () => {
    expect(isValidPhone("081234567890")).toBe(true);
    expect(isValidPhone("+6281234567890")).toBe(true);
    expect(isValidPhone("0812-3456-7890")).toBe(true);
  });

  it("menolak terlalu pendek, terlalu panjang, atau bukan angka", () => {
    expect(isValidPhone("1234567")).toBe(false);
    expect(isValidPhone("1234567890123456")).toBe(false);
    expect(isValidPhone("08123abc890")).toBe(false);
    expect(isValidPhone("")).toBe(false);
  });
});

describe("isValidName", () => {
  it("menerima nama 2-255 karakter setelah dipangkas", () => {
    expect(isValidName("Bu")).toBe(true);
    expect(isValidName("a".repeat(255))).toBe(true);
  });

  it("menolak nama kosong, 1 karakter, atau terlalu panjang", () => {
    expect(isValidName("   ")).toBe(false);
    expect(isValidName(" a ")).toBe(false);
    expect(isValidName("a".repeat(256))).toBe(false);
  });
});

describe("isValidEmail", () => {
  it("menerima format email biasa dan menolak yang salah", () => {
    expect(isValidEmail("budi@example.com")).toBe(true);
    expect(isValidEmail("budi@example")).toBe(false);
    expect(isValidEmail("budi example@x.com")).toBe(false);
    expect(isValidEmail(`${"a".repeat(320)}@x.com`)).toBe(false);
  });
});

describe("isAcceptablePassword", () => {
  it("menerima 8-128 karakter dengan huruf dan angka", () => {
    expect(isAcceptablePassword("abcd1234")).toBe(true);
    expect(isAcceptablePassword(`a1${"x".repeat(126)}`)).toBe(true);
  });

  it("menolak terlalu pendek, terlalu panjang, tanpa angka, atau tanpa huruf", () => {
    expect(isAcceptablePassword("abc123")).toBe(false);
    expect(isAcceptablePassword(`a1${"x".repeat(127)}`)).toBe(false);
    expect(isAcceptablePassword("abcdefgh")).toBe(false);
    expect(isAcceptablePassword("12345678")).toBe(false);
  });
});
