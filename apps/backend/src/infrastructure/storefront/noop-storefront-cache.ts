import type { AppLogger } from "../../application/ports/logger.port";
import type { StorefrontCache } from "../../application/ports/storefront-cache.port";

/** Dipakai kalau STOREFRONT_REVALIDATE_URL kosong (development/test). */
export class NoopStorefrontCache implements StorefrontCache {
  constructor(logger: AppLogger) {
    logger.info(
      { type: "system", event: "storefront.revalidate_disabled" },
      "storefront revalidation disabled, storefront relies on its cache expiry",
    );
  }

  invalidate(): void {}
}
