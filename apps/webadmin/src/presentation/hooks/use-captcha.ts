import { type RefCallback, useCallback, useRef } from "react";
import type { CaptchaAction, CaptchaWidget } from "../../application/ports/captcha.port";
import { container } from "../../container";

export interface Captcha {
  /** `ref` untuk `<div>` kosong di atas tombol submit. */
  containerRef: RefCallback<HTMLDivElement>;
  /** Untuk `onFocus` form: script baru diunduh saat pengunjung mulai mengisi. */
  preload: () => void;
  /** Panggil sekali per pengiriman, tepat sebelum request. Melempar `AppError`. */
  getToken: () => Promise<string>;
}

export function useCaptcha(action: CaptchaAction): Captcha {
  const element = useRef<HTMLDivElement | null>(null);
  const widget = useRef<CaptchaWidget | null>(null);

  // Callback ref, bukan useEffect: widget harus dilepas SEBELUM React membuang elemennya
  // (form di drawer bergantian dipasang), kalau tidak Turnstile kehilangan widgetnya.
  const containerRef = useCallback((node: HTMLDivElement | null) => {
    widget.current?.destroy();
    widget.current = null;
    element.current = node;
  }, []);

  const preload = useCallback(() => container.captcha.preload(), []);

  const getToken = useCallback(async () => {
    const target = element.current;
    if (!target) throw new Error("captcha container is not rendered");
    if (!widget.current) {
      const mounted = await container.captcha.mount(target, action);
      if (element.current !== target) {
        // Form ditutup selagi script diunduh.
        mounted.destroy();
        throw new Error("captcha container was removed");
      }
      widget.current = mounted;
    }
    return widget.current.getToken();
  }, [action]);

  return { containerRef, preload, getToken };
}
