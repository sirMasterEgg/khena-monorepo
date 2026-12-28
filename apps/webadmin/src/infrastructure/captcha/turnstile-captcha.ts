import type { ActionLogger } from "../../application/ports/action-logger.port";
import type {
  CaptchaAction,
  CaptchaProvider,
  CaptchaWidget,
} from "../../application/ports/captcha.port";
import { AppError } from "../../application/shared/app-error";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** Batas tunggu tanpa jawaban, mis. iframe challenge diblokir. Tidak berlaku saat pengunjung mengisi kotak. */
const SILENT_TIMEOUT_MS = 15_000;

interface TurnstileOptions {
  sitekey: string;
  action: string;
  appearance: "interaction-only";
  execution: "execute";
  size: "flexible" | "compact";
  theme: "light";
  language: "en";
  retry: "never";
  "refresh-expired": "never";
  "refresh-timeout": "never";
  "response-field": false;
  callback: (token: string) => void;
  /** Mengembalikan true: error sudah ditangani, Turnstile tidak menulisnya ke console. */
  "error-callback": (code: string) => boolean;
  "timeout-callback": () => void;
  "before-interactive-callback": () => void;
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileOptions): string | null | undefined;
  execute(widgetId: string): void;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const failed = () => new AppError(403, "CAPTCHA_FAILED", "captcha verification failed");
const unavailable = () =>
  new AppError(503, "CAPTCHA_UNAVAILABLE", "captcha verification unavailable");

let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(unavailable()));
    script.onerror = () => reject(unavailable());
    document.head.append(script);
  }).catch((error: unknown) => {
    // Pemblokir iklan atau jaringan putus: percobaan berikutnya mengunduh ulang.
    loading = null;
    throw error;
  });
  return loading;
}

/** Cloudflare Turnstile, mode Managed, hanya tampil bila perlu (K63). */
export class TurnstileCaptcha implements CaptchaProvider {
  private readonly siteKey: string;
  private readonly logger: ActionLogger;

  constructor(siteKey: string, logger: ActionLogger) {
    this.siteKey = siteKey;
    this.logger = logger;
  }

  preload(): void {
    loadTurnstile().catch(() => {});
  }

  async mount(container: HTMLElement, action: CaptchaAction): Promise<CaptchaWidget> {
    const api = await loadTurnstile();
    let pending: { resolve: (token: string) => void; reject: (error: AppError) => void } | null =
      null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = (finish: (current: NonNullable<typeof pending>) => void) => {
      clearTimeout(timer);
      const current = pending;
      pending = null;
      if (current) finish(current);
    };
    const fail = () => settle((current) => current.reject(failed()));
    const widgetId = api.render(container, {
      sitekey: this.siteKey,
      action,
      appearance: "interaction-only",
      execution: "execute",
      // Lebar minimum "flexible" 300px; layar sempit memakai kotak kecil.
      size: container.clientWidth >= 300 ? "flexible" : "compact",
      theme: "light",
      language: "en",
      retry: "never",
      "refresh-expired": "never",
      "refresh-timeout": "never",
      "response-field": false,
      callback: (token) => settle((current) => current.resolve(token)),
      "error-callback": (code) => {
        // 110200 = domain belum didaftarkan di widget, 400020 = site key salah.
        this.logger.log("captcha.error", { code, action }, "warn");
        fail();
        return true;
      },
      "timeout-callback": fail,
      "before-interactive-callback": () => clearTimeout(timer),
    });
    if (!widgetId) throw unavailable();

    let used = false;
    return {
      getToken: () =>
        new Promise<string>((resolve, reject) => {
          fail();
          pending = { resolve, reject };
          timer = setTimeout(() => {
            this.logger.log("captcha.error", { code: "silent-timeout", action }, "warn");
            settle((current) => current.reject(unavailable()));
          }, SILENT_TIMEOUT_MS);
          // Token lama sudah terpakai atau kedaluwarsa: setiap pengiriman memakai token baru.
          if (used) api.reset(widgetId);
          used = true;
          api.execute(widgetId);
        }),
      destroy: () => {
        fail();
        api.remove(widgetId);
      },
    };
  }
}
