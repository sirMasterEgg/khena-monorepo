import { describe, expect, it } from "bun:test";
import { BusinessRuleError } from "./errors";
import { assertValidSlug, slugCandidates, slugify, uniqueSlug } from "./slug";

describe("uniqueSlug", () => {
  it("memakai slug polos bila belum dipakai, lalu sufiks -2, -3 saat bentrok", async () => {
    const taken = new Set(["staff-gudang", "staff-gudang-2"]);
    const isTaken = async (slug: string) => taken.has(slug);
    expect(await uniqueSlug("Barista Senior", isTaken)).toBe("barista-senior");
    expect(await uniqueSlug("Staff Gudang", isTaken)).toBe("staff-gudang-3");
  });

  it("jatuh ke fallback bila teks tidak punya karakter valid", async () => {
    expect(await uniqueSlug("!!!", async () => false, "job")).toBe("job");
  });

  it("menyerah setelah 100 percobaan", async () => {
    await expect(uniqueSlug("x", async () => true)).rejects.toThrow("failed to generate");
  });
});

describe("slugify", () => {
  it("mengubah simbol dan spasi menjadi satu tanda hubung", () => {
    expect(slugify("Sofa & Kursi Tamu")).toBe("sofa-kursi-tamu");
    expect(slugify("  Meja   Makan  ")).toBe("meja-makan");
  });

  it("membuang aksen", () => {
    expect(slugify("Café Réunion Ångström")).toBe("cafe-reunion-angstrom");
  });

  it("memotong ke 120 karakter tanpa meninggalkan tanda hubung di ujung", () => {
    const slug = slugify(`${"a".repeat(119)} b`);
    expect(slug.length).toBeLessThanOrEqual(120);
    expect(slug.endsWith("-")).toBe(false);
    expect(slugify("a".repeat(200))).toHaveLength(120);
  });

  it("mengembalikan string kosong kalau tidak ada karakter yang bisa dipakai", () => {
    expect(slugify("!!!")).toBe("");
  });
});

describe("assertValidSlug", () => {
  it("menerima slug yang valid", () => {
    expect(() => assertValidSlug("sofa-alpha-2")).not.toThrow();
  });

  it("menolak huruf besar, spasi, garis ganda, tepi tanda hubung, kosong, dan terlalu panjang", () => {
    for (const bad of [
      "Sofa",
      "sofa alpha",
      "sofa--alpha",
      "-sofa",
      "sofa-",
      "",
      "a".repeat(121),
    ]) {
      expect(() => assertValidSlug(bad)).toThrow(BusinessRuleError);
    }
    expect(() => assertValidSlug("Bad Slug")).toThrow("invalid slug");
  });
});

describe("slugCandidates", () => {
  it("memberi slug polos lalu akhiran -2 sampai -50", () => {
    const candidates = slugCandidates("sofa-alpha");
    expect(candidates).toHaveLength(50);
    expect(candidates.slice(0, 3)).toEqual(["sofa-alpha", "sofa-alpha-2", "sofa-alpha-3"]);
    expect(candidates.at(-1)).toBe("sofa-alpha-50");
  });

  it("memotong slug panjang supaya akhiran tetap sah", () => {
    const long = `${"a".repeat(117)}-bc`;
    for (const candidate of slugCandidates(long)) {
      expect(() => assertValidSlug(candidate)).not.toThrow();
    }
    expect(slugCandidates(long)[1]).toBe(`${"a".repeat(117)}-2`);
  });
});
