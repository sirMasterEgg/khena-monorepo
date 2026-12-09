/**
 * Satu-satunya tempat membaca process.env di backend (00 §9). Dipanggil SEKALI
 * di main.ts, hasilnya diteruskan lewat container. Server menolak start kalau
 * ENV wajib tidak ada, supaya salah konfigurasi ketahuan saat deploy, bukan
 * saat request pertama.
 */
export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  databaseUrl: string;
  log: { level: "silent" | "debug" | "info"; dir: string };
  /** Origin webclient (CORS + trustedOrigins better-auth user). */
  appPublicUrl: string;
  /** Origin webadmin (CORS + trustedOrigins better-auth admin). */
  adminAppUrl: string;
  /** true kalau backend di belakang reverse proxy (IP diambil dari X-Forwarded-For). */
  trustProxy: boolean;
  storage: {
    endpoint: string;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
    /** Base URL publik file (CDN / bucket publik), tanpa trailing slash. */
    publicBaseUrl: string;
  };
  auth: {
    /** Base URL server ini (dipakai kedua instance better-auth). */
    baseUrl: string;
    /** Secret better-auth USER (webclient). */
    userSecret: string;
    /** Secret better-auth ADMIN (webadmin). */
    adminSecret: string;
    /** Secret HMAC token CSRF admin. */
    csrfSecret: string;
    /** true di production (HTTPS): cookie menjadi Secure. */
    cookieSecure: boolean;
  };
}

const MIN_SECRET_LENGTH = 32;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}

function oneOf<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const value = process.env[name] ?? fallback;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new Error(`Invalid env ${name}: ${value} (allowed: ${allowed.join(", ")})`);
  }
  return value as T;
}

export function loadConfig(): AppConfig {
  const nodeEnv = oneOf("NODE_ENV", ["development", "test", "production"] as const, "development");
  const logLevel = oneOf("LOG_LEVEL", ["silent", "debug", "info"] as const, "info");
  // Production minimal `info` supaya log aksi tidak hilang (00 §7.1).
  if (nodeEnv === "production" && logLevel === "silent") {
    throw new Error("LOG_LEVEL=silent is not allowed in production");
  }
  const databaseUrl = required("DATABASE_URL");
  // Pengaman: mode test tidak boleh menyentuh database dev/production.
  if (nodeEnv === "test" && !databaseUrl.includes("/khena_test")) {
    throw new Error("NODE_ENV=test must use the khena_test database");
  }
  const auth = {
    baseUrl: required("BETTER_AUTH_URL"),
    userSecret: required("BETTER_AUTH_SECRET"),
    adminSecret: required("ADMIN_BETTER_AUTH_SECRET"),
    csrfSecret: required("CSRF_SECRET"),
    cookieSecure: process.env.COOKIE_SECURE === "true",
  };
  const secrets = [
    ["BETTER_AUTH_SECRET", auth.userSecret],
    ["ADMIN_BETTER_AUTH_SECRET", auth.adminSecret],
    ["CSRF_SECRET", auth.csrfSecret],
  ] as const;
  for (const [name, value] of secrets) {
    if (value.length < MIN_SECRET_LENGTH) {
      throw new Error(`${name} must be at least ${MIN_SECRET_LENGTH} characters`);
    }
  }
  // Secret yang sama membuat satu sistem auth bisa memalsukan token sistem lain.
  if (new Set(secrets.map(([, value]) => value)).size !== secrets.length) {
    throw new Error(
      "BETTER_AUTH_SECRET, ADMIN_BETTER_AUTH_SECRET, and CSRF_SECRET must all be different",
    );
  }
  const storage = {
    endpoint: required("S3_ENDPOINT"),
    region: process.env.S3_REGION ?? "us-east-1",
    bucket: required("S3_BUCKET"),
    accessKeyId: required("S3_ACCESS_KEY_ID"),
    secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
    publicBaseUrl: required("MEDIA_PUBLIC_BASE_URL").replace(/\/+$/, ""),
  };
  return {
    nodeEnv,
    port: Number(process.env.PORT ?? 5000),
    databaseUrl,
    log: { level: logLevel, dir: process.env.LOG_DIR ?? "./logs" },
    appPublicUrl: required("APP_PUBLIC_URL"),
    adminAppUrl: required("ADMIN_APP_URL"),
    trustProxy: process.env.TRUST_PROXY === "true",
    storage,
    auth,
  };
}
