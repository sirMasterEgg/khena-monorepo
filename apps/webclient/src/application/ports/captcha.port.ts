/** Nama form; tampil di analitik Turnstile. Hanya huruf, angka, `_`, `-` (maks. 32). */
export type CaptchaAction =
  | "contact"
  | "career_application"
  | "catalogue_lead"
  | "newsletter"
  | "sign_up"
  | "sign_in"
  | "password_reset"
  | "checkout";

export interface CaptchaWidget {
  /** Menjalankan satu verifikasi. Token hanya berlaku untuk satu request (K62). */
  getToken(): Promise<string>;
  destroy(): void;
}

export interface CaptchaProvider {
  /** Mengunduh script lebih awal supaya pengiriman form tidak menunggu. Tidak pernah melempar. */
  preload(): void;
  /** Memasang widget di `container`. Kosong dan tanpa tinggi sampai pengunjung perlu berinteraksi. */
  mount(container: HTMLElement, action: CaptchaAction): Promise<CaptchaWidget>;
}
