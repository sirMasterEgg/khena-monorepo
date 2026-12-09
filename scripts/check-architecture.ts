/**
 * Pemeriksa aturan dependensi clean architecture untuk semua app di apps/*.
 *
 *   bun run arch
 *
 * Aturan (lihat docs/instruksi/00-aturan-global.md bagian "Clean Architecture"):
 *
 *   domain          → hanya boleh import domain + @khena/shared
 *   application     → hanya boleh import domain + application + @khena/shared
 *   infrastructure  → tidak boleh import presentation
 *   presentation    → tidak boleh import infrastructure (ambil dependency dari container)
 *   src/app (Next)  → diperlakukan sama dengan presentation
 *
 * File test (*.test.ts, *.test.tsx, *.spec.ts) dan folder di luar src/ tidak
 * diperiksa. Alias `@/` dianggap menunjuk ke `<app>/src/`.
 *
 * Keluar dengan kode 1 kalau ada pelanggaran, supaya bisa dipakai di CI.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

type Layer = "domain" | "application" | "infrastructure" | "presentation" | "other";

const ROOT = resolve(import.meta.dir, "..");
const APPS_DIR = join(ROOT, "apps");
const SOURCE_EXT = /\.(ts|tsx|mts|cts)$/;
const TEST_FILE = /\.(test|spec)\.(ts|tsx)$/;
// import x from "y" | export { x } from "y" | import "y" | import("y") | require("y")
const IMPORT_RE =
  /(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;

/** Paket yang boleh dipakai domain dan application selain kode internal. */
const PURE_PACKAGES = new Set(["@khena/shared"]);

interface Violation {
  file: string;
  specifier: string;
  reason: string;
}

function walk(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (SOURCE_EXT.test(name) && !TEST_FILE.test(name)) {
      out.push(full);
    }
  }
  return out;
}

/** Layer sebuah path absolut di dalam `<app>/src`. */
function layerOf(srcDir: string, absPath: string): Layer {
  const rel = relative(srcDir, absPath);
  if (rel.startsWith("..")) return "other";
  const first = rel.split(sep)[0];
  if (first === "domain") return "domain";
  if (first === "application") return "application";
  if (first === "infrastructure") return "infrastructure";
  if (first === "presentation" || first === "app") return "presentation";
  return "other";
}

/** Path absolut tujuan import, atau null kalau import paket npm. */
function resolveTarget(srcDir: string, fromFile: string, specifier: string): string | null {
  if (specifier.startsWith("@/")) return join(srcDir, specifier.slice(2));
  if (specifier.startsWith(".")) return resolve(dirname(fromFile), specifier);
  return null;
}

function packageName(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : (parts[0] ?? specifier);
}

function check(appDir: string): Violation[] {
  const srcDir = join(appDir, "src");
  const violations: Violation[] = [];

  for (const file of walk(srcDir)) {
    const from = layerOf(srcDir, file);
    if (from === "other") continue;

    const code = readFileSync(file, "utf8");
    for (const match of code.matchAll(IMPORT_RE)) {
      const specifier = match[1] ?? match[2] ?? match[3];
      if (!specifier) continue;

      const target = resolveTarget(srcDir, file, specifier);
      const fileRel = relative(ROOT, file).split(sep).join("/");

      if (target === null) {
        // Import paket npm / builtin.
        if (
          (from === "domain" || from === "application") &&
          !PURE_PACKAGES.has(packageName(specifier))
        ) {
          violations.push({
            file: fileRel,
            specifier,
            reason: `${from} tidak boleh import paket luar (hanya @khena/shared). Bungkus lewat port di application/ports.`,
          });
        }
        continue;
      }

      const to = layerOf(srcDir, target);
      if (from === "domain" && to !== "domain") {
        violations.push({
          file: fileRel,
          specifier,
          reason: `domain hanya boleh import domain (bukan ${to})`,
        });
      } else if (from === "application" && to !== "domain" && to !== "application") {
        violations.push({
          file: fileRel,
          specifier,
          reason: `application hanya boleh import domain/application (bukan ${to})`,
        });
      } else if (from === "infrastructure" && to === "presentation") {
        violations.push({
          file: fileRel,
          specifier,
          reason: "infrastructure tidak boleh import presentation",
        });
      } else if (from === "presentation" && to === "infrastructure") {
        violations.push({
          file: fileRel,
          specifier,
          reason:
            "presentation tidak boleh import infrastructure. Ambil dependency dari src/container.ts",
        });
      }
    }
  }
  return violations;
}

let apps: string[] = [];
try {
  apps = readdirSync(APPS_DIR)
    .map((name) => join(APPS_DIR, name))
    .filter((dir) => statSync(dir).isDirectory());
} catch {
  // Folder apps/ belum ada.
}

const all = apps.flatMap(check);
if (all.length > 0) {
  console.error(`✗ ${all.length} pelanggaran clean architecture:\n`);
  for (const v of all) {
    console.error(`  ${v.file}\n    import "${v.specifier}"\n    → ${v.reason}\n`);
  }
  process.exit(1);
}
process.stdout.write(`✓ clean architecture OK (${apps.length} app diperiksa)\n`);
