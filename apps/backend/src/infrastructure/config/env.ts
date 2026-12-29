import { parseMailbox } from "../mail/mailbox";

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
    /** Bucket tanpa akses publik untuk CV dan lampiran pesan (K67). */
    privateBucket: string;
    accessKeyId: string;
    secretAccessKey: string;
    /** Base URL publik file (CDN / bucket publik), tanpa trailing slash. */
    publicBaseUrl: string;
    /** Batas satu file upload langsung (byte). */
    maxDirectUploadBytes: number;
    /** Batas satu file upload multipart (byte). */
    maxMultipartUploadBytes: number;
  };
  shipping: {
    provider: "biteship" | "fake";
    biteshipApiKey: string;
    biteshipBaseUrl: string;
    /** Kode pos gudang asal (5 digit). */
    originPostalCode: string;
  };
  payment: {
    provider: "midtrans" | "fake";
    /** Selalu wajib: dipakai verifikasi signature webhook, termasuk oleh provider fake. */
    midtransServerKey: string;
    midtransIsProduction: boolean;
    /** Halaman webclient setelah bayar (callbacks.finish Snap). */
    finishRedirectUrl: string;
  };
  mail: {
    /** Satu driver aktif per proses (K44). `console` hanya development, `outbox` bukan production. */
    driver: MailDriver;
    /** Header From email keluar, mis. "Khena <no-reply@khena.co.id>". */
    from: string;
    /** Folder outbox (relatif terhadap apps/backend, di-.gitignore). */
    outboxDir: string;
    /** Hanya terisi kalau driver `resend`. */
    resend?: { apiKey: string };
    /** Hanya terisi kalau driver `mailtrap`. */
    mailtrap?: { apiToken: string; mode: "sending" | "sandbox"; inboxId?: string };
    /** Batas waktu satu request ke penyedia email. */
    timeoutMs: number;
  };
  captcha: {
    /** Secret key Cloudflare Turnstile (K62). */
    secretKey: string;
    timeoutMs: number;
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
    /** `lax` (default, production). `none` hanya untuk testing lintas situs (*.onrender.com), wajib Secure. */
    cookieSameSite: "lax" | "none";
  };
}

const MAIL_DRIVERS = ["console", "outbox", "resend", "mailtrap"] as const;
type MailDriver = (typeof MAIL_DRIVERS)[number];

const MIN_SECRET_LENGTH = 32;

function required(name: string, condition?: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing env: ${name}${condition ? ` (required when ${condition})` : ""}`);
  }
  return value;
}

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a positive integer`);
  return value;
}

function oneOf<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const value = process.env[name] ?? fallback;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new Error(`Invalid env ${name}: ${value} (allowed: ${allowed.join(", ")})`);
  }
  return value as T;
}

/**
 * Production wajib memilih penyedia secara eksplisit, supaya email tidak diam-diam hanya tercetak
 * atau tertulis ke file (K44, K45).
 */
function mailDriver(nodeEnv: AppConfig["nodeEnv"]): MailDriver {
  if (!process.env.MAILER_DRIVER) {
    if (nodeEnv === "production") required("MAILER_DRIVER", "NODE_ENV=production");
    return nodeEnv === "development" ? "console" : "outbox";
  }
  const driver = oneOf("MAILER_DRIVER", MAIL_DRIVERS, "outbox");
  const forbidden =
    (driver === "console" && nodeEnv !== "development") ||
    (driver === "outbox" && nodeEnv === "production");
  if (forbidden) {
    throw new Error(`MAILER_DRIVER=${driver} is not allowed when NODE_ENV=${nodeEnv}`);
  }
  return driver;
}

function mailConfig(nodeEnv: AppConfig["nodeEnv"]): AppConfig["mail"] {
  const driver = mailDriver(nodeEnv);
  const from = required("MAIL_FROM");
  // Hanya validasi format: salah ketik ketahuan saat start.
  parseMailbox(from);
  const mail = {
    driver,
    from,
    outboxDir: process.env.MAIL_OUTBOX_DIR ?? "./.mail-outbox",
    timeoutMs: positiveInt("MAIL_TIMEOUT_MS", 10_000),
  };
  if (driver === "resend") {
    return { ...mail, resend: { apiKey: required("RESEND_API_KEY", "MAILER_DRIVER=resend") } };
  }
  if (driver === "mailtrap") {
    const apiToken = required("MAILTRAP_API_TOKEN", "MAILER_DRIVER=mailtrap");
    const mode = oneOf("MAILTRAP_MODE", ["sending", "sandbox"] as const, "sending");
    const inboxId =
      mode === "sandbox" ? required("MAILTRAP_INBOX_ID", "MAILTRAP_MODE=sandbox") : undefined;
    return { ...mail, mailtrap: { apiToken, mode, inboxId } };
  }
  return mail;
}

/** Kunci uji resmi Cloudflare: selalu lolos / selalu gagal / token sudah dipakai. */
const TURNSTILE_TEST_SECRET = /^[123]x0+AA$/;
const TURNSTILE_ALWAYS_PASS_SECRET = "1x0000000000000000000000000000000AA";

/** Production wajib memakai secret asli: kunci uji meloloskan token apa pun (K62). */
function captchaConfig(nodeEnv: AppConfig["nodeEnv"]): AppConfig["captcha"] {
  const timeoutMs = positiveInt("TURNSTILE_TIMEOUT_MS", 5_000);
  if (nodeEnv !== "production") {
    return {
      secretKey: process.env.TURNSTILE_SECRET_KEY || TURNSTILE_ALWAYS_PASS_SECRET,
      timeoutMs,
    };
  }
  const secretKey = required("TURNSTILE_SECRET_KEY", "NODE_ENV=production");
  if (TURNSTILE_TEST_SECRET.test(secretKey)) {
    throw new Error("TURNSTILE_SECRET_KEY must not be a Cloudflare test key in production");
  }
  return { secretKey, timeoutMs };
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
    cookieSameSite: oneOf("COOKIE_SAME_SITE", ["lax", "none"] as const, "lax"),
  };
  // Browser membuang cookie SameSite=None tanpa Secure: lebih baik gagal saat start.
  if (auth.cookieSameSite === "none" && !auth.cookieSecure) {
    throw new Error("COOKIE_SAME_SITE=none requires COOKIE_SECURE=true");
  }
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
    privateBucket: required("S3_PRIVATE_BUCKET"),
    accessKeyId: required("S3_ACCESS_KEY_ID"),
    secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
    publicBaseUrl: required("MEDIA_PUBLIC_BASE_URL").replace(/\/+$/, ""),
    maxDirectUploadBytes: positiveInt("MEDIA_MAX_DIRECT_UPLOAD_BYTES", 10 * 1024 * 1024),
    maxMultipartUploadBytes: positiveInt("MEDIA_MAX_MULTIPART_UPLOAD_BYTES", 500 * 1024 * 1024),
  };
  // Bucket media terbuka untuk publik: nama yang sama membuat CV bisa dibuka tanpa login (K67).
  if (storage.privateBucket === storage.bucket) {
    throw new Error("S3_PRIVATE_BUCKET must be different from S3_BUCKET");
  }
  const shippingProvider = oneOf("SHIPPING_PROVIDER", ["biteship", "fake"] as const, "biteship");
  const paymentProvider = oneOf("PAYMENT_PROVIDER", ["midtrans", "fake"] as const, "midtrans");
  if (nodeEnv === "production" && (shippingProvider === "fake" || paymentProvider === "fake")) {
    throw new Error("SHIPPING_PROVIDER and PAYMENT_PROVIDER must not be fake in production");
  }
  const shipping = {
    provider: shippingProvider,
    biteshipApiKey: process.env.BITESHIP_API_KEY ?? "",
    biteshipBaseUrl: (process.env.BITESHIP_BASE_URL ?? "https://api.biteship.com").replace(
      /\/+$/,
      "",
    ),
    originPostalCode: required("SHIPPING_ORIGIN_POSTAL_CODE"),
  };
  if (!/^[0-9]{5}$/.test(shipping.originPostalCode)) {
    throw new Error("SHIPPING_ORIGIN_POSTAL_CODE must be 5 digits");
  }
  if (shipping.provider === "biteship" && !shipping.biteshipApiKey) {
    throw new Error("Missing env: BITESHIP_API_KEY (required when SHIPPING_PROVIDER=biteship)");
  }
  const payment = {
    provider: paymentProvider,
    midtransServerKey: required("MIDTRANS_SERVER_KEY"),
    midtransIsProduction: process.env.MIDTRANS_IS_PRODUCTION === "true",
    finishRedirectUrl: required("MIDTRANS_FINISH_REDIRECT_URL"),
  };
  const mail = mailConfig(nodeEnv);
  return {
    nodeEnv,
    port: Number(process.env.PORT ?? 5000),
    databaseUrl,
    log: { level: logLevel, dir: process.env.LOG_DIR ?? "./logs" },
    appPublicUrl: required("APP_PUBLIC_URL"),
    adminAppUrl: required("ADMIN_APP_URL"),
    trustProxy: process.env.TRUST_PROXY === "true",
    storage,
    shipping,
    payment,
    mail,
    captcha: captchaConfig(nodeEnv),
    auth,
  };
}
