/**
 * Mock API untuk harness visual-parity. Melayani fixture JSON supaya app lama dan app baru
 * menerima data yang sama.
 *
 * Pemakaian: bun tools/visual-parity/mock-api.ts --port <n> --set <old|new> [--assets-only]
 * Skenario dipilih lewat header `x-parity-scenario`, cookie `parity_scenario`, atau env
 * `PARITY_DEFAULT_SCENARIO` (untuk website lama yang tidak bisa diberi header).
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const port = Number(arg("port") ?? 5999);
const set = arg("set") ?? "new";
const assetsOnly = process.argv.includes("--assets-only");
let activeScenario: string | undefined;

interface FixtureEntry {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}
type Fixture = Record<string, FixtureEntry>;

function loadFile(path: string): Fixture {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Fixture) : {};
}

function loadScenario(scenario: string): Fixture {
  const dir = join(ROOT, "fixtures", set);
  const safe = scenario.replace(/[^a-zA-Z0-9_-]/g, "");
  return { ...loadFile(join(dir, "_common.json")), ...loadFile(join(dir, `${safe}.json`)) };
}

function cookieValue(header: string | null, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function matchPattern(pattern: string, path: string): boolean {
  const a = pattern.split("/");
  const b = path.split("/");
  if (a.length !== b.length) return false;
  return a.every((segment, i) => segment.startsWith(":") || segment === b[i]);
}

/** Query dinormalisasi (diurutkan per key) supaya kunci fixture `GET /api/products?category=sofa&page=1` stabil. */
function normalizedQuery(url: URL): string {
  const entries = [...url.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
  return entries.map(([k, v]) => `${k}=${v}`).join("&");
}

function findEntry(
  fixture: Fixture,
  method: string,
  path: string,
  query = "",
): FixtureEntry | undefined {
  if (query) {
    const withQuery = fixture[`${method} ${path}?${query}`];
    if (withQuery) return withQuery;
  }
  const exact = fixture[`${method} ${path}`];
  if (exact) return exact;
  for (const [key, entry] of Object.entries(fixture)) {
    const [m, p] = key.split(" ");
    if (m === method && p?.includes(":") && matchPattern(p, path)) return entry;
  }
  return undefined;
}

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
  webp: "image/webp",
};

Bun.serve({
  port,
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    const cors: Record<string, string> = {
      "Access-Control-Allow-Origin": origin ?? "*",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Headers": request.headers.get("access-control-request-headers") ?? "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    if (url.pathname.startsWith("/assets/")) {
      const file = Bun.file(
        join(ROOT, "assets", url.pathname.slice("/assets/".length).replace(/\.\./g, "")),
      );
      if (!(await file.exists())) return new Response("not found", { status: 404, headers: cors });
      const ext = url.pathname.split(".").pop() ?? "";
      return new Response(file, {
        headers: { ...cors, "Content-Type": MIME[ext] ?? "application/octet-stream" },
      });
    }
    if (assetsOnly) return new Response("not found", { status: 404, headers: cors });

    // Kontrol skenario aktif untuk klien yang tidak bisa membawa header/cookie (fetch server-side website lama).
    if (url.pathname === "/__scenario") {
      activeScenario = url.searchParams.get("name") ?? undefined;
      return Response.json({ scenario: activeScenario ?? null }, { headers: cors });
    }

    const scenario =
      request.headers.get("x-parity-scenario") ??
      cookieValue(request.headers.get("cookie"), "parity_scenario") ??
      activeScenario ??
      process.env.PARITY_DEFAULT_SCENARIO ??
      "_common";
    const fixture = loadScenario(scenario);
    const entry = findEntry(fixture, request.method, url.pathname, normalizedQuery(url));
    if (!entry) {
      const message = `parity fixture missing: ${request.method} ${url.pathname}`;
      process.stderr.write(`[mock:${set}] (${scenario}) ${message}\n`);
      return Response.json(
        { error: { code: "NOT_FOUND", message } },
        { status: 404, headers: cors },
      );
    }
    return new Response(entry.body === undefined ? null : JSON.stringify(entry.body), {
      status: entry.status,
      headers: { ...cors, "Content-Type": "application/json", ...entry.headers },
    });
  },
});

process.stdout.write(`mock-api (${assetsOnly ? "assets" : set}) di http://localhost:${port}\n`);
