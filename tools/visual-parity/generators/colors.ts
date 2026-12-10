import { api, both, type FixtureSet, ISO, list, ok } from "./lib";
import { MEDIA_FILES, newFile, oldFile } from "./media";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };

export const FINISHES = [
  { id: "fin-1", name: "Matte" },
  { id: "fin-2", name: "Gloss" },
  { id: "fin-3", name: "Velvet" },
];

const swatch = MEDIA_FILES[0];
if (!swatch) throw new Error("media fixture kosong");

export const COLORS = [
  {
    id: "col-1",
    name: "Sand Linen",
    hex: "d8c3a5",
    finish: 0,
    swatch: false,
    notes: "Supplier code SL-01",
  },
  { id: "col-2", name: "Charcoal", hex: "36454f", finish: 0, swatch: false, notes: null },
  { id: "col-3", name: "Ivory", hex: "fffff0", finish: 1, swatch: false, notes: null },
  {
    id: "col-4",
    name: "Terracotta",
    hex: "b23a2f",
    finish: 1,
    swatch: true,
    notes: "Photo swatch",
  },
] as const;

function finishItem(set: FixtureSet, f: (typeof FINISHES)[number], withColors: boolean) {
  if (set === "old") {
    return {
      ...f,
      createdAt: ISO.a,
      updatedAt: ISO.a,
      colors: COLORS.filter((c) => FINISHES[c.finish]?.id === f.id && withColors).map((c) => ({
        id: c.id,
        name: c.name,
        hexCode: c.hex,
        swatchPhoto: c.swatch ? oldFile(swatch) : null,
        notes: c.notes,
      })),
    };
  }
  return { ...f, createdAt: ISO.a, updatedAt: ISO.a, ...AUDIT };
}

function colorItem(c: (typeof COLORS)[number]) {
  const f = FINISHES[c.finish];
  if (!f) throw new Error("finish tidak ada");
  return {
    id: c.id,
    name: c.name,
    hexCode: `#${c.hex.toUpperCase()}`,
    finish: { id: f.id, name: f.name },
    swatch: c.swatch ? newFile(swatch) : null,
    notes: c.notes,
    createdAt: ISO.a,
    updatedAt: ISO.a,
    ...AUDIT,
  };
}

function scenario(set: FixtureSet, withColors: boolean) {
  const p = api(set);
  const finishes = FINISHES.map((f) => finishItem(set, f, withColors));
  const out: Record<string, ReturnType<typeof ok>> = {
    [`GET ${p}/finishes`]: ok(list(finishes, { limit: 100 })),
  };
  // Backend lama membawa color di dalam finish; backend baru memisahkannya.
  if (set === "new") {
    out[`GET ${p}/colors`] = ok(list(withColors ? COLORS.map(colorItem) : [], { limit: 100 }));
  }
  return out;
}

export function generateColors(): void {
  both("color-list", (set) => scenario(set, true));
  both("color-empty", (set) => scenario(set, false));
}
