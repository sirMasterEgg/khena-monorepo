// Composition root: satu-satunya tempat adapter infrastructure dibuat dan dirangkai.
import { BetterAuthAdminGateway } from "./infrastructure/auth/better-auth-admin-gateway";
import { TurnstileCaptcha } from "./infrastructure/captcha/turnstile-captcha";
import { env } from "./infrastructure/config/env";
import { HttpActionLogger } from "./infrastructure/logging/http-action-logger";
import { EventSourceNotificationStream } from "./infrastructure/notification/event-source-notification-stream";
import { PdfjsCoverRenderer } from "./infrastructure/pdf/pdfjs-cover-renderer";
import { HttpAccessRepository } from "./infrastructure/repositories/http-access.repository";
import { HttpCareInstructionRepository } from "./infrastructure/repositories/http-care-instruction.repository";
import {
  HttpApplicantRepository,
  HttpInquiryRepository,
  HttpJobRepository,
  HttpLeadRepository,
  HttpNamedRefRepository,
  HttpNewsletterRepository,
} from "./infrastructure/repositories/http-career.repository";
import { HttpCategoryRepository } from "./infrastructure/repositories/http-category.repository";
import { HttpCollectionRepository } from "./infrastructure/repositories/http-collection.repository";
import { HttpColorRepository } from "./infrastructure/repositories/http-color.repository";
import { HttpCustomerRepository } from "./infrastructure/repositories/http-customer.repository";
import { HttpDashboardRepository } from "./infrastructure/repositories/http-dashboard.repository";
import { HttpDiscountRepository } from "./infrastructure/repositories/http-discount.repository";
import { HttpFinishRepository } from "./infrastructure/repositories/http-finish.repository";
import { HttpMediaRepository } from "./infrastructure/repositories/http-media.repository";
import { HttpNotificationRepository } from "./infrastructure/repositories/http-notification.repository";
import { HttpOrderRepository } from "./infrastructure/repositories/http-order.repository";
import {
  HttpDeliveryRepository,
  HttpMarketplaceRepository,
  HttpPosRepository,
} from "./infrastructure/repositories/http-order-channel.repository";
import { HttpPageRepository } from "./infrastructure/repositories/http-page.repository";
import { HttpProductRepository } from "./infrastructure/repositories/http-product.repository";
import {
  HttpPurchaseOrderRepository,
  HttpSupplierRepository,
} from "./infrastructure/repositories/http-purchasing.repository";
import { HttpRoomTypeRepository } from "./infrastructure/repositories/http-room-type.repository";
import { HttpStockRepository } from "./infrastructure/repositories/http-stock.repository";
import { FileUploadSource } from "./infrastructure/upload/file-upload-source";

export { setUnauthorizedHandler } from "./infrastructure/http/api-client";

const logger = new HttpActionLogger();

export const container = {
  logger,
  auth: new BetterAuthAdminGateway(),
  captcha: new TurnstileCaptcha(env.turnstileSiteKey, logger),
  careInstructions: new HttpCareInstructionRepository(),
  categories: new HttpCategoryRepository(),
  collections: new HttpCollectionRepository(),
  colors: new HttpColorRepository(),
  finishes: new HttpFinishRepository(),
  products: new HttpProductRepository(),
  roomTypes: new HttpRoomTypeRepository(),
  media: new HttpMediaRepository(),
  /** Membungkus `File` browser untuk use case upload (presentation tidak boleh import infrastructure). */
  toUploadSource: (file: File) => new FileUploadSource(file),
  orders: new HttpOrderRepository(),
  pos: new HttpPosRepository(),
  deliveries: new HttpDeliveryRepository(),
  marketplace: new HttpMarketplaceRepository(),
  access: new HttpAccessRepository(),
  notifications: new HttpNotificationRepository(),
  notificationStream: new EventSourceNotificationStream(),
  pdfCover: new PdfjsCoverRenderer(),
  stocks: new HttpStockRepository(),
  suppliers: new HttpSupplierRepository(),
  purchaseOrders: new HttpPurchaseOrderRepository(),
  customers: new HttpCustomerRepository(),
  discounts: new HttpDiscountRepository(),
  dashboard: new HttpDashboardRepository(),
  pages: new HttpPageRepository(),
  jobs: new HttpJobRepository(),
  applicants: new HttpApplicantRepository(),
  departments: new HttpNamedRefRepository("/admin/departments"),
  employmentTypes: new HttpNamedRefRepository("/admin/employment-types"),
  inquiries: new HttpInquiryRepository(),
  leads: new HttpLeadRepository(),
  newsletter: new HttpNewsletterRepository(),
};
