/**
 * Pembantu pembuat fixture parity. Data ditulis SEKALI (bentuk netral), lalu diterjemahkan ke format
 * backend lama (`fixtures/old`) dan backend monorepo (`fixtures/new`), supaya kedua app menerima data
 * yang sama persis. Jalankan: `bun run --cwd tools/visual-parity fixtures`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures");

export type FixtureSet = "old" | "new";
export interface FixtureEntry {
  status: number;
  body?: unknown;
}
export type Fixture = Record<string, FixtureEntry>;

/** Semua URL gambar fixture menunjuk ke server aset parity (port 9000). */
export const asset = (file: string): string => `http://localhost:9000/assets/${file}`;

export const ok = (body: unknown): FixtureEntry => ({ status: 200, body });
export const created = (body: unknown): FixtureEntry => ({ status: 201, body });

export function meta(page: number, limit: number, total: number) {
  return { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
}

/** Envelope list: `{ data: [...], meta }` (format sama di lama dan baru). */
export function list<T>(items: T[], opts: { page?: number; limit?: number; total?: number } = {}) {
  const page = opts.page ?? 1;
  const limit = opts.limit ?? 20;
  return { data: items, meta: meta(page, limit, opts.total ?? items.length) };
}

export const data = <T>(value: T) => ({ data: value });

export const ISO = {
  a: "2026-11-20T03:00:00.000Z",
  b: "2026-11-21T04:30:00.000Z",
  c: "2026-11-22T05:15:00.000Z",
  d: "2026-11-23T06:45:00.000Z",
};

export function writeScenario(set: FixtureSet, scenario: string, fixture: Fixture): void {
  const dir = join(ROOT, set);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${scenario}.json`), `${JSON.stringify(fixture, null, 2)}\n`);
}

/** Satu skenario ditulis untuk kedua set: `build(set)` mengembalikan fixture sesuai format set itu. */
export function both(scenario: string, build: (set: FixtureSet) => Fixture): void {
  writeScenario("old", scenario, build("old"));
  writeScenario("new", scenario, build("new"));
}

/** Awalan path API per set. */
export const api = (set: FixtureSet): string => (set === "old" ? "/api" : "/api/admin");
