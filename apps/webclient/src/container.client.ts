// Composition root untuk BROWSER. Aman diimpor saat server-render: tidak mengakses `window` saat import
// (akses `window` hanya di dalam method dan konstruktor logger yang memeriksa `typeof window`).

import { BetterAuthUserGateway } from "./infrastructure/auth/better-auth-user-gateway";
import { TurnstileCaptcha } from "./infrastructure/captcha/turnstile-captcha";
import { env } from "./infrastructure/config/env";
import { createHttpClient } from "./infrastructure/http/http-client";
import { HttpActionLogger } from "./infrastructure/logging/http-action-logger";
import { HttpCareerDetailRepository } from "./infrastructure/repositories/http-info.repositories";
import { HttpOrderRepository } from "./infrastructure/repositories/http-order.repository";
import { HttpProductSearchRepository } from "./infrastructure/repositories/http-product-search.repository";
import { HttpWishlistRepository } from "./infrastructure/repositories/http-wishlist.repository";
import { HttpNewsletterService } from "./infrastructure/services/http-newsletter.service";
import {
  HttpCareerApplicationService,
  HttpInquiryService,
  HttpLeadService,
} from "./infrastructure/services/http-public-forms.service";
import { LocalStorageCartStorage } from "./infrastructure/storage/local-storage-cart";
import { LocalStorageOrderBookmarks } from "./infrastructure/storage/local-storage-order-bookmarks";

const http = createHttpClient({ credentials: "include" });
const logger = new HttpActionLogger();

export const containerClient = {
  config: { whatsappOrderNumber: env.whatsappOrderNumber, appUrl: env.appUrl },
  http,
  logger,
  auth: new BetterAuthUserGateway(),
  captcha: new TurnstileCaptcha(env.turnstileSiteKey, logger),
  cart: new LocalStorageCartStorage(),
  orders: new HttpOrderRepository(http),
  bookmarks: new LocalStorageOrderBookmarks(),
  search: new HttpProductSearchRepository(http),
  newsletter: new HttpNewsletterService(http),
  wishlist: new HttpWishlistRepository(http),
  careerDetail: new HttpCareerDetailRepository(http),
  careerApplication: new HttpCareerApplicationService(http),
  inquiries: new HttpInquiryService(http),
  leads: new HttpLeadService(http),
};
