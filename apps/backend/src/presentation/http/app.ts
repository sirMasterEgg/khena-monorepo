import { cors } from "@elysia/cors";
import { CAPTCHA_TOKEN_HEADER } from "@khena/shared";
import { Elysia } from "elysia";
import type { Container } from "../../container";
import { betterAuthRoutes } from "./auth/better-auth.routes";
import { adminAdministratorController } from "./modules/access/admin-administrator.controller";
import { adminAuthController } from "./modules/access/admin-auth.controller";
import { adminPermissionController } from "./modules/access/admin-permission.controller";
import { adminProfileController } from "./modules/access/admin-profile.controller";
import { adminRoleController } from "./modules/access/admin-role.controller";
import {
  adminApplicantController,
  adminJobController,
  adminReferenceController,
  publicCareerController,
} from "./modules/career/career.controllers";
import {
  adminInquiryController,
  adminLeadController,
  adminNewsletterController,
  publicInquiryController,
  publicLeadController,
  publicNewsletterController,
} from "./modules/career/inquiry.controllers";
import { adminCareInstructionController } from "./modules/catalog/admin-care-instruction.controller";
import { adminCategoryController } from "./modules/catalog/admin-category.controller";
import { adminColorController } from "./modules/catalog/admin-color.controller";
import { adminFinishController } from "./modules/catalog/admin-finish.controller";
import { adminProductController } from "./modules/catalog/admin-product.controller";
import { adminProductImageController } from "./modules/catalog/admin-product-image.controller";
import { adminRoomTypeController } from "./modules/catalog/admin-room-type.controller";
import { adminStockController } from "./modules/catalog/admin-stock.controller";
import { adminVariantController } from "./modules/catalog/admin-variant.controller";
import { publicCategoryController } from "./modules/catalog/public-category.controller";
import { publicCollectionController } from "./modules/catalog/public-collection.controller";
import { publicProductController } from "./modules/catalog/public-product.controller";
import { adminPageController, publicPageController } from "./modules/cms/admin-page.controller";
import { adminCollectionController } from "./modules/collection/admin-collection.controller";
import { adminCustomerController } from "./modules/customer/admin-customer.controller";
import { adminDashboardController } from "./modules/dashboard/admin-dashboard.controller";
import { adminDiscountController } from "./modules/discount/admin-discount.controller";
import { promoController } from "./modules/discount/promo.controller";
import { clientLogController } from "./modules/logging/client-log.controller";
import { adminMediaController } from "./modules/media/admin-media.controller";
import { adminNotificationController } from "./modules/notification/admin-notification.controller";
import { adminOrderController } from "./modules/order/admin-order.controller";
import {
  adminDeliveryController,
  adminMarketplaceController,
  adminPosController,
} from "./modules/order/channel.controllers";
import { checkoutController } from "./modules/order/checkout.controller";
import { orderPublicController } from "./modules/order/order-public.controller";
import { paymentWebhookController } from "./modules/order/payment-webhook.controller";
import { adminPurchaseOrderController } from "./modules/purchasing/admin-purchase-order.controller";
import { adminSupplierController } from "./modules/purchasing/admin-supplier.controller";
import { healthController } from "./modules/system/health.controller";
import { wishlistController } from "./modules/wishlist/wishlist.controller";
import { adminSessionPlugin } from "./plugins/admin-session.plugin";
import { errorHandlerPlugin } from "./plugins/error-handler.plugin";
import { requestContextPlugin } from "./plugins/request-context.plugin";
import { requestLoggerPlugin } from "./plugins/request-logger.plugin";
import { userSessionPlugin } from "./plugins/user-session.plugin";

/**
 * Merakit aplikasi HTTP dari container. Dipakai main.ts (server sungguhan)
 * dan test (container berisi fake). Urutan .use() penting: plugin global dulu,
 * baru controller.
 */
/**
 * Modul admin lanjutan (13+) dikelompokkan dalam sub-instance supaya tipe Elysia tidak melewati
 * batas kedalaman instansiasi TypeScript pada rantai .use() utama.
 */
function adminInventoryModules(container: Container) {
  return new Elysia({ name: "admin-inventory-modules" })
    .use(adminStockController(container))
    .use(adminSupplierController(container))
    .use(adminPurchaseOrderController(container));
}

/** Modul customer dan diskon (14). */
function adminCustomerModules(container: Container) {
  return new Elysia({ name: "admin-customer-modules" })
    .use(adminCustomerController(container))
    .use(adminDiscountController(container))
    .use(promoController(container));
}

/** Order admin dan kanal penjualan offline: POS, delivery, marketplace (15). */
function adminSalesModules(container: Container) {
  return new Elysia({ name: "admin-sales-modules" })
    .use(adminOrderController(container))
    .use(adminPosController(container))
    .use(adminDeliveryController(container))
    .use(adminMarketplaceController(container));
}

/** Endpoint publik storefront (katalog, checkout, order, webhook pembayaran). */
function storefrontModules(container: Container) {
  return new Elysia({ name: "storefront-modules" })
    .use(publicCategoryController(container))
    .use(publicCollectionController(container))
    .use(publicProductController(container))
    .use(checkoutController(container))
    .use(orderPublicController(container))
    .use(wishlistController(container))
    .use(paymentWebhookController(container));
}

/** Karier, pesan kontak, lead, dan newsletter: admin dan publik (16). */
function engagementModules(container: Container) {
  return new Elysia({ name: "engagement-modules" })
    .use(adminReferenceController(container))
    .use(adminJobController(container))
    .use(adminApplicantController(container))
    .use(publicCareerController(container))
    .use(adminInquiryController(container))
    .use(publicInquiryController(container))
    .use(adminLeadController(container))
    .use(publicLeadController(container))
    .use(adminNewsletterController(container))
    .use(publicNewsletterController(container));
}

/** Dashboard (16) dan notifikasi admin (20). */
function dashboardModules(container: Container) {
  return new Elysia({ name: "dashboard-modules" })
    .use(adminDashboardController(container))
    .use(adminNotificationController(container));
}

/** CMS halaman storefront (16). */
function cmsModules(container: Container) {
  return new Elysia({ name: "cms-modules" })
    .use(adminPageController(container))
    .use(publicPageController(container));
}

export function createApp(container: Container) {
  const { config, logger } = container;
  return new Elysia({ prefix: "/api" })
    .use(
      cors({
        // Cookie sesi → credentials wajib true → origin wajib eksplisit.
        origin: [config.appPublicUrl, config.adminAppUrl],
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Request-Id", CAPTCHA_TOKEN_HEADER],
        exposeHeaders: ["X-Request-Id"],
      }),
    )
    .use(requestContextPlugin())
    .use(requestLoggerPlugin(logger))
    .use(errorHandlerPlugin(logger))
    .use(betterAuthRoutes(container))
    .use(adminSessionPlugin(container))
    .use(userSessionPlugin(container))
    .use(healthController(container))
    .use(clientLogController(container))
    .use(adminAuthController(container))
    .use(adminAdministratorController(container))
    .use(adminProfileController(container))
    .use(adminRoleController(container))
    .use(adminPermissionController(container))
    .use(adminMediaController(container))
    .use(adminCollectionController(container))
    .use(adminCategoryController(container))
    .use(adminColorController(container))
    .use(adminRoomTypeController(container))
    .use(adminFinishController(container))
    .use(adminCareInstructionController(container))
    .use(adminProductController(container))
    .use(adminVariantController(container))
    .use(adminInventoryModules(container))
    .use(adminCustomerModules(container))
    .use(adminProductImageController(container))
    .use(storefrontModules(container))
    .use(adminSalesModules(container))
    .use(cmsModules(container))
    .use(dashboardModules(container))
    .use(engagementModules(container));
}

export type App = ReturnType<typeof createApp>;
