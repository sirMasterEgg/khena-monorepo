import { AdminSessionResolver } from "./application/access/admin-session.resolver";
import { CreateAdministratorUseCase } from "./application/access/create-administrator.use-case";
import { CreateRoleUseCase } from "./application/access/create-role.use-case";
import { DeleteAdministratorUseCase } from "./application/access/delete-administrator.use-case";
import { DeleteRoleUseCase } from "./application/access/delete-role.use-case";
import { GetAdministratorUseCase } from "./application/access/get-administrator.use-case";
import { GetMeUseCase } from "./application/access/get-me.use-case";
import { GetRoleUseCase } from "./application/access/get-role.use-case";
import { IssueCsrfTokenUseCase } from "./application/access/issue-csrf-token.use-case";
import { ListAdministratorsUseCase } from "./application/access/list-administrators.use-case";
import { ListPermissionsUseCase } from "./application/access/list-permissions.use-case";
import { ListRolesUseCase } from "./application/access/list-roles.use-case";
import { SyncPermissionsUseCase } from "./application/access/sync-permissions.use-case";
import { UpdateAdministratorUseCase } from "./application/access/update-administrator.use-case";
import { UpdateMyProfileUseCase } from "./application/access/update-my-profile.use-case";
import { UpdateRoleUseCase } from "./application/access/update-role.use-case";
import { UserAccountPolicy } from "./application/account/user-account.policy";
import {
  ApplyToJobUseCase,
  CreateJobUseCase,
  CreateNamedRefUseCase,
  DEPARTMENT_KIND,
  DeleteApplicantUseCase,
  DeleteJobUseCase,
  DeleteNamedRefUseCase,
  DownloadApplicantCvUseCase,
  EMPLOYMENT_TYPE_KIND,
  GetJobUseCase,
  GetPublicJobUseCase,
  JobSummaryUseCase,
  ListApplicantsUseCase,
  ListDepartmentsUseCase,
  ListEmploymentTypesUseCase,
  ListJobsUseCase,
  ListPublicJobsUseCase,
  UpdateJobUseCase,
  UpdateNamedRefUseCase,
} from "./application/career/career-use-cases";
import { AdjustStockUseCase } from "./application/catalog/adjust-stock.use-case";
import {
  CreateCareInstructionUseCase,
  DeleteCareInstructionUseCase,
  ListCareInstructionsUseCase,
  SeedDefaultCareInstructionsUseCase,
  UpdateCareInstructionUseCase,
} from "./application/catalog/care-instruction-use-cases";
import { CategoryStatsUseCase } from "./application/catalog/category-stats.use-case";
import { CountPublicCategoryProductsUseCase } from "./application/catalog/count-public-category-products.use-case";
import { CreateCategoryUseCase } from "./application/catalog/create-category.use-case";
import { CreateColorUseCase } from "./application/catalog/create-color.use-case";
import { CreateProductUseCase } from "./application/catalog/create-product.use-case";
import { CreateVariantUseCase } from "./application/catalog/create-variant.use-case";
import { DeleteCategoryUseCase } from "./application/catalog/delete-category.use-case";
import { DeleteColorUseCase } from "./application/catalog/delete-color.use-case";
import { DeleteProductUseCase } from "./application/catalog/delete-product.use-case";
import { DeleteProductImageUseCase } from "./application/catalog/delete-product-image.use-case";
import { DeleteVariantUseCase } from "./application/catalog/delete-variant.use-case";
import { DuplicateProductUseCase } from "./application/catalog/duplicate-product.use-case";
import {
  CreateFinishUseCase,
  DeleteFinishUseCase,
  ListFinishesUseCase,
} from "./application/catalog/finish-use-cases";
import { GetCategoryUseCase } from "./application/catalog/get-category.use-case";
import { GetColorUseCase } from "./application/catalog/get-color.use-case";
import { GetProductUseCase } from "./application/catalog/get-product.use-case";
import {
  GetPublicProductByIdUseCase,
  GetPublicProductUseCase,
} from "./application/catalog/get-public-product.use-case";
import { ListCategoriesUseCase } from "./application/catalog/list-categories.use-case";
import { ListColorsUseCase } from "./application/catalog/list-colors.use-case";
import { ListProductsUseCase } from "./application/catalog/list-products.use-case";
import { ListPublicCategoriesUseCase } from "./application/catalog/list-public-categories.use-case";
import { ListPublicCollectionsUseCase } from "./application/catalog/list-public-collections.use-case";
import { ListPublicProductsUseCase } from "./application/catalog/list-public-products.use-case";
import { ListRelatedPublicProductsUseCase } from "./application/catalog/list-related-public-products.use-case";
import { ListStockMovementsUseCase } from "./application/catalog/list-stock-movements.use-case";
import {
  ExportProductsCsvUseCase,
  ImportProductsCsvUseCase,
} from "./application/catalog/product-csv-use-cases";
import { ProductStatsUseCase } from "./application/catalog/product-stats.use-case";
import {
  CreateRoomTypeUseCase,
  DeleteRoomTypeUseCase,
  ListRoomTypesUseCase,
  UpdateRoomTypeUseCase,
} from "./application/catalog/room-type-use-cases";
import {
  GetStockSkuStatusUseCase,
  ListStockActivityUseCase,
  ListStockReorderUseCase,
  StockStatsUseCase,
} from "./application/catalog/stock-report-use-cases";
import {
  AdjustStockBySkuUseCase,
  BulkAdjustExampleUseCase,
  BulkAdjustStockUseCase,
} from "./application/catalog/stock-sku-use-cases";
import { UpdateCategoryUseCase } from "./application/catalog/update-category.use-case";
import { UpdateColorUseCase } from "./application/catalog/update-color.use-case";
import { UpdateProductUseCase } from "./application/catalog/update-product.use-case";
import { UpdateProductImageUseCase } from "./application/catalog/update-product-image.use-case";
import { UpdateVariantUseCase } from "./application/catalog/update-variant.use-case";
import { UploadProductImagesUseCase } from "./application/catalog/upload-product-images.use-case";
import {
  AbortPageUploadUseCase,
  CompletePageUploadUseCase,
  InitPageUploadUseCase,
  PutPageUploadPartUseCase,
} from "./application/cms/page-upload-use-cases";
import {
  CreatePageUseCase,
  GetPageUseCase,
  ListPagesUseCase,
  ListPublicPagesUseCase,
  UpdatePageUseCase,
} from "./application/cms/page-use-cases";
import {
  CollectionStatsUseCase,
  CreateCollectionUseCase,
  DeleteCollectionUseCase,
  GetCollectionUseCase,
  ListCollectionsUseCase,
  UpdateCollectionUseCase,
} from "./application/collection/collection-use-cases";
import {
  CreateCustomerUseCase,
  CustomerStatsUseCase,
  ExportCustomersCsvUseCase,
  GetCustomerUseCase,
  ListCustomersUseCase,
  UpdateCustomerUseCase,
} from "./application/customer/customer-use-cases";
import {
  GetDashboardUseCase,
  GetPendingTasksUseCase,
} from "./application/dashboard/dashboard-use-cases";
import {
  CreateDiscountUseCase,
  DeleteDiscountUseCase,
  DiscountStatsUseCase,
  GetDiscountUseCase,
  ListDiscountsUseCase,
  UpdateDiscountUseCase,
} from "./application/discount/discount-use-cases";
import {
  CreateLeadUseCase,
  DeleteInquiryUseCase,
  DeleteLeadUseCase,
  DeleteNewsletterSubscriberUseCase,
  DownloadInquiryAttachmentUseCase,
  GetInquiryUseCase,
  ListInquiriesUseCase,
  ListLeadsUseCase,
  ListNewsletterSubscribersUseCase,
  MarkInquiryReadUseCase,
  MarkInquiryRepliedUseCase,
  SubmitInquiryUseCase,
  SubscribeNewsletterUseCase,
  ToggleInquiryStarUseCase,
} from "./application/inquiry/inquiry-use-cases";
import { RecordClientLogsUseCase } from "./application/logging/record-client-logs.use-case";
import {
  BrowseMediaUseCase,
  DeleteMediaFileUseCase,
  DownloadMediaFileUseCase,
  GetMediaFileUseCase,
  UpdateMediaFileUseCase,
} from "./application/media/browse-and-file-use-cases";
import {
  CreateFolderUseCase,
  DeleteFolderUseCase,
  UpdateFolderUseCase,
} from "./application/media/folder-use-cases";
import {
  MultipartAbortUseCase,
  MultipartCompleteUseCase,
  MultipartInitUseCase,
  MultipartPartUseCase,
  UploadDirectUseCase,
} from "./application/media/upload-use-cases";
import {
  ListNotificationsUseCase,
  MarkAllNotificationsReadUseCase,
  MarkNotificationReadUseCase,
  NotificationSummaryUseCase,
  StreamNotificationsUseCase,
} from "./application/notification/notification-use-cases";
import { CalculateShippingUseCase } from "./application/order/calculate-shipping.use-case";
import { CheckoutUseCase } from "./application/order/checkout.use-case";
import {
  DeliveryStatsUseCase,
  ListDeliveriesUseCase,
  ListOverdueDeliveriesUseCase,
} from "./application/order/delivery-use-cases";
import { GetAdminOrderUseCase } from "./application/order/get-admin-order.use-case";
import { GetMyOrderUseCase } from "./application/order/get-my-order.use-case";
import { HandlePaymentNotificationUseCase } from "./application/order/handle-payment-notification.use-case";
import { ListAdminOrdersUseCase } from "./application/order/list-admin-orders.use-case";
import { ListMyOrdersUseCase } from "./application/order/list-my-orders.use-case";
import {
  DeleteMarketplaceOrderUseCase,
  ImportMarketplaceCsvUseCase,
  ListMarketplaceOrdersUseCase,
  LogMarketplaceOrderUseCase,
  MarketplaceStatsUseCase,
  MarketplaceTemplateUseCase,
} from "./application/order/marketplace-use-cases";
import {
  CreateManualOrderUseCase,
  ExportOrdersCsvUseCase,
  MarkOrderPackedUseCase,
  OrderInvoicesUseCase,
  OrderShippingLabelsUseCase,
  OrderStatsUseCase,
  SearchOrderVariantsUseCase,
  UpdateOrderDetailsUseCase,
} from "./application/order/order-admin-use-cases";
import { CreatePosOrderUseCase } from "./application/order/pos-use-cases";
import { TrackOrderUseCase } from "./application/order/track-order.use-case";
import { UpdateOrderStatusUseCase } from "./application/order/update-order-status.use-case";
import type {
  AdminAuthSession,
  SessionReader,
  UserSession,
} from "./application/ports/auth-session.port";
import type { CaptchaVerifier } from "./application/ports/captcha-verifier.port";
import type { CsrfTokens } from "./application/ports/csrf-token.port";
import type { FileStorage } from "./application/ports/file-storage.port";
import type { AppLogger } from "./application/ports/logger.port";
import { ValidatePromoUseCase } from "./application/promo/evaluate-promo-for-cart";
import {
  CreatePurchaseOrderDraftUseCase,
  CreatePurchaseOrderUseCase,
  DeletePurchaseOrderUseCase,
  GetPurchaseOrderUseCase,
  ListPurchaseOrdersUseCase,
  PurchaseOrderStatsUseCase,
  UpdatePurchaseOrderUseCase,
} from "./application/purchasing/purchase-order-use-cases";
import {
  CreateSupplierUseCase,
  DeleteSupplierUseCase,
  GetSupplierUseCase,
  ListSuppliersUseCase,
  UpdateSupplierUseCase,
} from "./application/purchasing/supplier-use-cases";
import { CheckHealthUseCase } from "./application/system/check-health.use-case";
import {
  AddWishlistItemUseCase,
  ListWishlistItemsUseCase,
  RemoveWishlistItemUseCase,
} from "./application/wishlist/wishlist-use-cases";
import { SYSTEM_ACTOR } from "./domain/shared/actor";
import { createAdminAuth } from "./infrastructure/auth/admin-auth";
import {
  AdminSessionReader,
  UserSessionReader,
} from "./infrastructure/auth/better-auth-session-readers";
import { BunPasswordHasher } from "./infrastructure/auth/bun-password-hasher";
import { HmacCsrfTokens } from "./infrastructure/auth/hmac-csrf-tokens";
import { createUserAuth } from "./infrastructure/auth/user-auth";
import { TurnstileCaptchaVerifier } from "./infrastructure/captcha/turnstile-captcha-verifier";
import type { AppConfig } from "./infrastructure/config/env";
import { NodeCsvCodec } from "./infrastructure/csv/csv-codec";
import { createDb } from "./infrastructure/db/client";
import { DrizzleHealth } from "./infrastructure/db/drizzle-health";
import { DrizzleUnitOfWork } from "./infrastructure/db/drizzle-unit-of-work";
import { DrizzleDashboardQuery } from "./infrastructure/db/queries/drizzle-dashboard.query";
import { DrizzleOrderCatalogQuery } from "./infrastructure/db/queries/drizzle-order-catalog.query";
import { DrizzlePublicCatalogQuery } from "./infrastructure/db/queries/drizzle-public-catalog.query";
import { DrizzleStockQuery } from "./infrastructure/db/queries/drizzle-stock.query";
import { createRepositories } from "./infrastructure/db/repositories";
import { createPinoLogger } from "./infrastructure/logging/pino-logger";
import { createMailer } from "./infrastructure/mail/create-mailer";
import { InMemoryNotificationHub } from "./infrastructure/notification/in-memory-notification-hub";
import { FakePaymentGateway } from "./infrastructure/payment/fake-payment-gateway";
import { MidtransPaymentGateway } from "./infrastructure/payment/midtrans-payment-gateway";
import { PdfLibInspector } from "./infrastructure/pdf/pdf-lib-inspector";
import { CryptoSecureTokens } from "./infrastructure/security/crypto-secure-tokens";
import { BiteshipShippingRateProvider } from "./infrastructure/shipping/biteship-shipping-rate-provider";
import { FakeShippingRateProvider } from "./infrastructure/shipping/fake-shipping-rate-provider";
import { BunS3FileStorage } from "./infrastructure/storage/bun-s3-file-storage";
import { BunS3PrivateFileStorage } from "./infrastructure/storage/bun-s3-private-file-storage";
import { MagicBytesFileTypeDetector } from "./infrastructure/storage/file-type-detector";
import { SystemClock } from "./infrastructure/system/system-clock";
import { UuidV7IdGenerator } from "./infrastructure/system/uuid-v7-id-generator";
import { runAction } from "./presentation/http/run-action";

export type { AppConfig } from "./infrastructure/config/env";

/**
 * COMPOSITION ROOT (00 §3). Satu-satunya tempat adapter infrastructure dibuat
 * dan dirangkai ke use case. Presentation hanya melihat tipe Container.
 */
export interface Container {
  config: AppConfig;
  /** Dipakai presentation untuk membentuk URL publik file. */
  storage: FileStorage;
  logger: AppLogger;
  /** Dipakai endpoint form publik dan checkout sebelum use case dijalankan (K62). */
  captcha: CaptchaVerifier;
  auth: {
    /** Handler better-auth user (/api/auth/*) dan admin (/api/admin/auth/*). */
    userHandler: (request: Request) => Promise<Response>;
    adminHandler: (request: Request) => Promise<Response>;
    userSessions: SessionReader<UserSession>;
    adminResolver: AdminSessionResolver;
    csrf: CsrfTokens;
  };
  useCases: {
    system: { checkHealth: CheckHealthUseCase };
    logging: { recordClientLogs: RecordClientLogsUseCase };
    catalog: {
      listCategories: ListCategoriesUseCase;
      getCategory: GetCategoryUseCase;
      createCategory: CreateCategoryUseCase;
      updateCategory: UpdateCategoryUseCase;
      deleteCategory: DeleteCategoryUseCase;
      listPublicCategories: ListPublicCategoriesUseCase;
      countPublicCategoryProducts: CountPublicCategoryProductsUseCase;
      categoryStats: CategoryStatsUseCase;
      listRoomTypes: ListRoomTypesUseCase;
      createRoomType: CreateRoomTypeUseCase;
      updateRoomType: UpdateRoomTypeUseCase;
      deleteRoomType: DeleteRoomTypeUseCase;
      listFinishes: ListFinishesUseCase;
      createFinish: CreateFinishUseCase;
      deleteFinish: DeleteFinishUseCase;
      listCareInstructions: ListCareInstructionsUseCase;
      createCareInstruction: CreateCareInstructionUseCase;
      updateCareInstruction: UpdateCareInstructionUseCase;
      deleteCareInstruction: DeleteCareInstructionUseCase;
      seedDefaultCareInstructions: SeedDefaultCareInstructionsUseCase;
      listColors: ListColorsUseCase;
      getColor: GetColorUseCase;
      createColor: CreateColorUseCase;
      updateColor: UpdateColorUseCase;
      deleteColor: DeleteColorUseCase;
      listProducts: ListProductsUseCase;
      productStats: ProductStatsUseCase;
      exportProductsCsv: ExportProductsCsvUseCase;
      importProductsCsv: ImportProductsCsvUseCase;
      getProduct: GetProductUseCase;
      createProduct: CreateProductUseCase;
      duplicateProduct: DuplicateProductUseCase;
      updateProduct: UpdateProductUseCase;
      deleteProduct: DeleteProductUseCase;
      createVariant: CreateVariantUseCase;
      updateVariant: UpdateVariantUseCase;
      deleteVariant: DeleteVariantUseCase;
      adjustStock: AdjustStockUseCase;
      listStockMovements: ListStockMovementsUseCase;
      uploadProductImages: UploadProductImagesUseCase;
      updateProductImage: UpdateProductImageUseCase;
      deleteProductImage: DeleteProductImageUseCase;
      listPublicProducts: ListPublicProductsUseCase;
      getPublicProduct: GetPublicProductUseCase;
      getPublicProductById: GetPublicProductByIdUseCase;
      listRelatedPublicProducts: ListRelatedPublicProductsUseCase;
      listPublicCollections: ListPublicCollectionsUseCase;
    };
    purchasing: {
      createSupplier: CreateSupplierUseCase;
      listSuppliers: ListSuppliersUseCase;
      getSupplier: GetSupplierUseCase;
      updateSupplier: UpdateSupplierUseCase;
      deleteSupplier: DeleteSupplierUseCase;
      createPurchaseOrder: CreatePurchaseOrderUseCase;
      createPurchaseOrderDraft: CreatePurchaseOrderDraftUseCase;
      listPurchaseOrders: ListPurchaseOrdersUseCase;
      purchaseOrderStats: PurchaseOrderStatsUseCase;
      getPurchaseOrder: GetPurchaseOrderUseCase;
      updatePurchaseOrder: UpdatePurchaseOrderUseCase;
      deletePurchaseOrder: DeletePurchaseOrderUseCase;
    };
    discount: {
      createDiscount: CreateDiscountUseCase;
      listDiscounts: ListDiscountsUseCase;
      discountStats: DiscountStatsUseCase;
      getDiscount: GetDiscountUseCase;
      updateDiscount: UpdateDiscountUseCase;
      deleteDiscount: DeleteDiscountUseCase;
    };
    promo: {
      validate: ValidatePromoUseCase;
    };
    pos: {
      create: CreatePosOrderUseCase;
    };
    delivery: {
      stats: DeliveryStatsUseCase;
      list: ListDeliveriesUseCase;
      overdue: ListOverdueDeliveriesUseCase;
    };
    career: {
      listDepartments: ListDepartmentsUseCase;
      listEmploymentTypes: ListEmploymentTypesUseCase;
      createDepartment: CreateNamedRefUseCase;
      updateDepartment: UpdateNamedRefUseCase;
      deleteDepartment: DeleteNamedRefUseCase;
      createEmploymentType: CreateNamedRefUseCase;
      updateEmploymentType: UpdateNamedRefUseCase;
      deleteEmploymentType: DeleteNamedRefUseCase;
      createJob: CreateJobUseCase;
      updateJob: UpdateJobUseCase;
      listJobs: ListJobsUseCase;
      jobSummary: JobSummaryUseCase;
      getJob: GetJobUseCase;
      deleteJob: DeleteJobUseCase;
      listPublicJobs: ListPublicJobsUseCase;
      getPublicJob: GetPublicJobUseCase;
      apply: ApplyToJobUseCase;
      listApplicants: ListApplicantsUseCase;
      deleteApplicant: DeleteApplicantUseCase;
      downloadApplicantCv: DownloadApplicantCvUseCase;
    };
    notification: {
      list: ListNotificationsUseCase;
      summary: NotificationSummaryUseCase;
      markRead: MarkNotificationReadUseCase;
      markAllRead: MarkAllNotificationsReadUseCase;
      stream: StreamNotificationsUseCase;
    };
    inquiry: {
      submit: SubmitInquiryUseCase;
      list: ListInquiriesUseCase;
      get: GetInquiryUseCase;
      markRead: MarkInquiryReadUseCase;
      toggleStar: ToggleInquiryStarUseCase;
      markReplied: MarkInquiryRepliedUseCase;
      delete: DeleteInquiryUseCase;
      downloadAttachment: DownloadInquiryAttachmentUseCase;
    };
    wishlist: {
      add: AddWishlistItemUseCase;
      list: ListWishlistItemsUseCase;
      remove: RemoveWishlistItemUseCase;
    };
    marketing: {
      createLead: CreateLeadUseCase;
      listLeads: ListLeadsUseCase;
      deleteLead: DeleteLeadUseCase;
      subscribe: SubscribeNewsletterUseCase;
      listSubscribers: ListNewsletterSubscribersUseCase;
      deleteSubscriber: DeleteNewsletterSubscriberUseCase;
    };
    dashboard: {
      getDashboard: GetDashboardUseCase;
      getPending: GetPendingTasksUseCase;
    };
    cms: {
      createPage: CreatePageUseCase;
      updatePage: UpdatePageUseCase;
      initUpload: InitPageUploadUseCase;
      putUploadPart: PutPageUploadPartUseCase;
      completeUpload: CompletePageUploadUseCase;
      abortUpload: AbortPageUploadUseCase;
      listPages: ListPagesUseCase;
      getPage: GetPageUseCase;
      listPublicPages: ListPublicPagesUseCase;
    };
    marketplace: {
      template: MarketplaceTemplateUseCase;
      stats: MarketplaceStatsUseCase;
      list: ListMarketplaceOrdersUseCase;
      log: LogMarketplaceOrderUseCase;
      importCsv: ImportMarketplaceCsvUseCase;
      delete: DeleteMarketplaceOrderUseCase;
    };
    customer: {
      createCustomer: CreateCustomerUseCase;
      listCustomers: ListCustomersUseCase;
      exportCustomersCsv: ExportCustomersCsvUseCase;
      customerStats: CustomerStatsUseCase;
      getCustomer: GetCustomerUseCase;
      updateCustomer: UpdateCustomerUseCase;
    };
    stock: {
      adjustBySku: AdjustStockBySkuUseCase;
      bulkAdjust: BulkAdjustStockUseCase;
      bulkExample: BulkAdjustExampleUseCase;
      activity: ListStockActivityUseCase;
      stats: StockStatsUseCase;
      reorderList: ListStockReorderUseCase;
      skuStatus: GetStockSkuStatusUseCase;
    };
    order: {
      calculateShipping: CalculateShippingUseCase;
      checkout: CheckoutUseCase;
      handlePaymentNotification: HandlePaymentNotificationUseCase;
      track: TrackOrderUseCase;
      listMyOrders: ListMyOrdersUseCase;
      getMyOrder: GetMyOrderUseCase;
      listAdminOrders: ListAdminOrdersUseCase;
      getAdminOrder: GetAdminOrderUseCase;
      updateOrderStatus: UpdateOrderStatusUseCase;
      stats: OrderStatsUseCase;
      createManual: CreateManualOrderUseCase;
      updateDetails: UpdateOrderDetailsUseCase;
      markPacked: MarkOrderPackedUseCase;
      exportCsv: ExportOrdersCsvUseCase;
      invoices: OrderInvoicesUseCase;
      shippingLabels: OrderShippingLabelsUseCase;
      searchVariants: SearchOrderVariantsUseCase;
    };
    collection: {
      listCollections: ListCollectionsUseCase;
      getCollection: GetCollectionUseCase;
      collectionStats: CollectionStatsUseCase;
      createCollection: CreateCollectionUseCase;
      updateCollection: UpdateCollectionUseCase;
      deleteCollection: DeleteCollectionUseCase;
    };
    media: {
      createFolder: CreateFolderUseCase;
      updateFolder: UpdateFolderUseCase;
      deleteFolder: DeleteFolderUseCase;
      uploadDirect: UploadDirectUseCase;
      multipartInit: MultipartInitUseCase;
      multipartPart: MultipartPartUseCase;
      multipartComplete: MultipartCompleteUseCase;
      multipartAbort: MultipartAbortUseCase;
      browse: BrowseMediaUseCase;
      getFile: GetMediaFileUseCase;
      downloadFile: DownloadMediaFileUseCase;
      updateFile: UpdateMediaFileUseCase;
      deleteFile: DeleteMediaFileUseCase;
    };
    access: {
      getMe: GetMeUseCase;
      issueCsrfToken: IssueCsrfTokenUseCase;
      syncPermissions: SyncPermissionsUseCase;
      listPermissions: ListPermissionsUseCase;
      listRoles: ListRolesUseCase;
      getRole: GetRoleUseCase;
      createRole: CreateRoleUseCase;
      updateRole: UpdateRoleUseCase;
      deleteRole: DeleteRoleUseCase;
      listAdministrators: ListAdministratorsUseCase;
      getAdministrator: GetAdministratorUseCase;
      createAdministrator: CreateAdministratorUseCase;
      updateAdministrator: UpdateAdministratorUseCase;
      deleteAdministrator: DeleteAdministratorUseCase;
      updateMyProfile: UpdateMyProfileUseCase;
    };
  };
  /** Dipanggil main.ts sebelum listen: menyinkronkan permission registry ke DB. */
  startup(): Promise<void>;
  /** Tutup koneksi DB saat shutdown. */
  shutdown(): Promise<void>;
}

export async function createContainer(
  config: AppConfig,
  /** `stopping`: server akan berhenti, koneksi berumur panjang (SSE) harus diakhiri. */
  options: { stopping?: AbortSignal } = {},
): Promise<Container> {
  const logger = await createPinoLogger(config);
  const { db, pool } = createDb(config.databaseUrl);

  const notificationHub = new InMemoryNotificationHub(logger);
  const repos = createRepositories(db, {
    onNotificationCreated: (n) => notificationHub.publish(n),
  });
  const uow = new DrizzleUnitOfWork(db, notificationHub);
  const hasher = new BunPasswordHasher();
  const csrf = new HmacCsrfTokens(config.auth.csrfSecret);
  const ids = new UuidV7IdGenerator();
  const storage = new BunS3FileStorage(config.storage);
  const privateStorage = new BunS3PrivateFileStorage(config.storage);
  const detector = new MagicBytesFileTypeDetector();
  const clock = new SystemClock();
  const privateDeps = { storage: privateStorage, detector, ids, logger };
  const pageUploadDeps = {
    uploads: repos.pageUploads,
    storage,
    detector,
    ids,
    limits: config.storage,
  };
  const pageWriteDeps = {
    pages: repos.pages,
    uploads: repos.pageUploads,
    storage,
    detector,
    ids,
    logger,
    pdf: new PdfLibInspector(),
    clock,
  };
  const jobDeps = {
    jobs: repos.jobs,
    departments: repos.departments,
    employmentTypes: repos.employmentTypes,
    ids,
  };
  const tokens = new CryptoSecureTokens();
  const shipping =
    config.shipping.provider === "biteship"
      ? new BiteshipShippingRateProvider(config.shipping, logger)
      : new FakeShippingRateProvider();
  const payments =
    config.payment.provider === "midtrans"
      ? new MidtransPaymentGateway(config.payment, logger)
      : new FakePaymentGateway({
          serverKey: config.payment.midtransServerKey,
          finishRedirectUrl: config.payment.finishRedirectUrl,
        });
  const publicCatalog = new DrizzlePublicCatalogQuery(db);
  const stockQuery = new DrizzleStockQuery(db);
  const dashboardDeps = {
    dashboard: new DrizzleDashboardQuery(db),
    stock: stockQuery,
    storage,
    clock,
  };
  const orderCatalog = new DrizzleOrderCatalogQuery(db);
  const csv = new NodeCsvCodec();
  const catalogDeps = {
    products: repos.products,
    variants: repos.variants,
    stock: repos.stock,
    productImages: repos.productImages,
    media: repos.media,
    careInstructions: repos.careInstructions,
    collections: repos.collections,
    categories: repos.categories,
    colors: repos.colors,
    ids,
    uow,
    storage,
    csv: new NodeCsvCodec(),
  };

  const mediaUploadDeps = {
    folders: repos.folders,
    media: repos.media,
    storage,
    detector,
    ids,
    clock,
    logger,
    limits: config.storage,
  };

  const mailer = createMailer(config, { nextId: () => ids.next(), now: () => clock.now() });
  logger.info({ type: "system", mailer: config.mail.driver }, "mailer configured");
  const captcha = new TurnstileCaptchaVerifier(config.captcha, logger);
  const userAuth = createUserAuth({
    captcha,
    db,
    config,
    policy: new UserAccountPolicy({ accounts: repos.userAccounts }),
    mailer,
    logger,
  });
  const adminAuth = createAdminAuth({ db, config, hasher, captcha });
  const adminSessions: SessionReader<AdminAuthSession> = new AdminSessionReader(adminAuth);

  const useCases: Container["useCases"] = {
    system: { checkHealth: new CheckHealthUseCase({ database: new DrizzleHealth(db) }) },
    logging: { recordClientLogs: new RecordClientLogsUseCase({ logger }) },
    catalog: {
      listCategories: new ListCategoriesUseCase({ categories: repos.categories }),
      getCategory: new GetCategoryUseCase({ categories: repos.categories }),
      createCategory: new CreateCategoryUseCase({
        categories: repos.categories,
        roomTypes: repos.roomTypes,
        ids,
      }),
      updateCategory: new UpdateCategoryUseCase({
        categories: repos.categories,
        roomTypes: repos.roomTypes,
      }),
      deleteCategory: new DeleteCategoryUseCase({ categories: repos.categories }),
      listPublicCategories: new ListPublicCategoriesUseCase({ catalog: publicCatalog }),
      countPublicCategoryProducts: new CountPublicCategoryProductsUseCase({
        catalog: publicCatalog,
      }),
      categoryStats: new CategoryStatsUseCase({ categories: repos.categories }),
      listRoomTypes: new ListRoomTypesUseCase({ roomTypes: repos.roomTypes }),
      createRoomType: new CreateRoomTypeUseCase({ roomTypes: repos.roomTypes, ids }),
      updateRoomType: new UpdateRoomTypeUseCase({ roomTypes: repos.roomTypes }),
      deleteRoomType: new DeleteRoomTypeUseCase({ roomTypes: repos.roomTypes }),
      listFinishes: new ListFinishesUseCase({ finishes: repos.finishes }),
      createFinish: new CreateFinishUseCase({ finishes: repos.finishes, ids }),
      deleteFinish: new DeleteFinishUseCase({ finishes: repos.finishes }),
      listCareInstructions: new ListCareInstructionsUseCase({
        careInstructions: repos.careInstructions,
      }),
      createCareInstruction: new CreateCareInstructionUseCase({
        careInstructions: repos.careInstructions,
        ids,
      }),
      updateCareInstruction: new UpdateCareInstructionUseCase({
        careInstructions: repos.careInstructions,
      }),
      deleteCareInstruction: new DeleteCareInstructionUseCase({
        careInstructions: repos.careInstructions,
      }),
      seedDefaultCareInstructions: new SeedDefaultCareInstructionsUseCase({
        careInstructions: repos.careInstructions,
        ids,
      }),
      listColors: new ListColorsUseCase({ colors: repos.colors, media: repos.media }),
      getColor: new GetColorUseCase({ colors: repos.colors, media: repos.media }),
      createColor: new CreateColorUseCase({
        colors: repos.colors,
        finishes: repos.finishes,
        media: repos.media,
        ids,
      }),
      updateColor: new UpdateColorUseCase({
        colors: repos.colors,
        finishes: repos.finishes,
        media: repos.media,
      }),
      deleteColor: new DeleteColorUseCase({ colors: repos.colors }),
      productStats: new ProductStatsUseCase({ products: repos.products }),
      exportProductsCsv: new ExportProductsCsvUseCase({ ...catalogDeps }),
      listProducts: new ListProductsUseCase({ products: repos.products, storage }),
      getProduct: new GetProductUseCase(catalogDeps),
      createProduct: new CreateProductUseCase(catalogDeps),
      duplicateProduct: new DuplicateProductUseCase(catalogDeps),
      importProductsCsv: new ImportProductsCsvUseCase({
        ...catalogDeps,
        createProduct: new CreateProductUseCase(catalogDeps),
      }),
      updateProduct: new UpdateProductUseCase(catalogDeps),
      deleteProduct: new DeleteProductUseCase({ products: repos.products, uow }),
      createVariant: new CreateVariantUseCase({ ...catalogDeps, colors: repos.colors, ids, uow }),
      updateVariant: new UpdateVariantUseCase({ ...catalogDeps, colors: repos.colors }),
      deleteVariant: new DeleteVariantUseCase({
        products: repos.products,
        variants: repos.variants,
      }),
      adjustStock: new AdjustStockUseCase({ ids, uow }),
      listStockMovements: new ListStockMovementsUseCase({
        variants: repos.variants,
        stock: repos.stock,
      }),
      uploadProductImages: new UploadProductImagesUseCase({
        products: repos.products,
        variants: repos.variants,
        storage,
        detector,
        ids,
        uow,
        logger,
      }),
      updateProductImage: new UpdateProductImageUseCase({
        productImages: repos.productImages,
        variants: repos.variants,
        storage,
      }),
      deleteProductImage: new DeleteProductImageUseCase({ productImages: repos.productImages }),
      listPublicProducts: new ListPublicProductsUseCase({ catalog: publicCatalog, storage }),
      getPublicProduct: new GetPublicProductUseCase({ catalog: publicCatalog, storage }),
      getPublicProductById: new GetPublicProductByIdUseCase({ catalog: publicCatalog, storage }),
      listRelatedPublicProducts: new ListRelatedPublicProductsUseCase({
        catalog: publicCatalog,
        storage,
      }),
      listPublicCollections: new ListPublicCollectionsUseCase({ catalog: publicCatalog, storage }),
    },
    purchasing: {
      createSupplier: new CreateSupplierUseCase({ suppliers: repos.suppliers, ids }),
      listSuppliers: new ListSuppliersUseCase({ suppliers: repos.suppliers }),
      getSupplier: new GetSupplierUseCase({ suppliers: repos.suppliers }),
      updateSupplier: new UpdateSupplierUseCase({ suppliers: repos.suppliers }),
      deleteSupplier: new DeleteSupplierUseCase({
        suppliers: repos.suppliers,
        purchaseOrders: repos.purchaseOrders,
      }),
      createPurchaseOrder: new CreatePurchaseOrderUseCase({ ids, uow }),
      createPurchaseOrderDraft: new CreatePurchaseOrderDraftUseCase({ ids, uow }),
      listPurchaseOrders: new ListPurchaseOrdersUseCase({ purchaseOrders: repos.purchaseOrders }),
      purchaseOrderStats: new PurchaseOrderStatsUseCase({
        purchaseOrders: repos.purchaseOrders,
        suppliers: repos.suppliers,
      }),
      getPurchaseOrder: new GetPurchaseOrderUseCase({ purchaseOrders: repos.purchaseOrders }),
      updatePurchaseOrder: new UpdatePurchaseOrderUseCase({ ids, uow, clock }),
      deletePurchaseOrder: new DeletePurchaseOrderUseCase({ uow }),
    },
    discount: {
      createDiscount: new CreateDiscountUseCase({ discounts: repos.discounts, ids, clock }),
      listDiscounts: new ListDiscountsUseCase({ discounts: repos.discounts, clock }),
      discountStats: new DiscountStatsUseCase({ discounts: repos.discounts, clock }),
      getDiscount: new GetDiscountUseCase({ discounts: repos.discounts, clock }),
      updateDiscount: new UpdateDiscountUseCase({ discounts: repos.discounts, clock }),
      deleteDiscount: new DeleteDiscountUseCase({ discounts: repos.discounts }),
    },
    promo: {
      validate: new ValidatePromoUseCase({
        variants: repos.variants,
        discounts: repos.discounts,
        customers: repos.customers,
        newsletter: repos.newsletter,
        clock,
      }),
    },
    pos: {
      create: new CreatePosOrderUseCase({
        variants: repos.variants,
        administrators: repos.administrators,
        clock,
        ids,
        uow,
      }),
    },
    delivery: {
      stats: new DeliveryStatsUseCase({ orders: repos.orders, clock }),
      list: new ListDeliveriesUseCase({ orders: repos.orders, clock }),
      overdue: new ListOverdueDeliveriesUseCase({ orders: repos.orders, clock }),
    },
    career: {
      listDepartments: new ListDepartmentsUseCase({ departments: repos.departments }),
      listEmploymentTypes: new ListEmploymentTypesUseCase({
        employmentTypes: repos.employmentTypes,
      }),
      createDepartment: new CreateNamedRefUseCase(
        { refs: repos.departments, ids },
        DEPARTMENT_KIND,
      ),
      updateDepartment: new UpdateNamedRefUseCase(
        { refs: repos.departments, ids },
        DEPARTMENT_KIND,
      ),
      deleteDepartment: new DeleteNamedRefUseCase(
        { refs: repos.departments, ids },
        DEPARTMENT_KIND,
      ),
      createEmploymentType: new CreateNamedRefUseCase(
        { refs: repos.employmentTypes, ids },
        EMPLOYMENT_TYPE_KIND,
      ),
      updateEmploymentType: new UpdateNamedRefUseCase(
        { refs: repos.employmentTypes, ids },
        EMPLOYMENT_TYPE_KIND,
      ),
      deleteEmploymentType: new DeleteNamedRefUseCase(
        { refs: repos.employmentTypes, ids },
        EMPLOYMENT_TYPE_KIND,
      ),
      createJob: new CreateJobUseCase(jobDeps),
      updateJob: new UpdateJobUseCase(jobDeps),
      listJobs: new ListJobsUseCase({ jobs: repos.jobs }),
      jobSummary: new JobSummaryUseCase({ jobs: repos.jobs }),
      getJob: new GetJobUseCase({ jobs: repos.jobs }),
      deleteJob: new DeleteJobUseCase({ jobs: repos.jobs }),
      listPublicJobs: new ListPublicJobsUseCase({ jobs: repos.jobs }),
      getPublicJob: new GetPublicJobUseCase({ jobs: repos.jobs }),
      apply: new ApplyToJobUseCase({ ...privateDeps, jobs: repos.jobs, uow: uow }),
      listApplicants: new ListApplicantsUseCase({ uow: uow }),
      deleteApplicant: new DeleteApplicantUseCase({ ...privateDeps, uow: uow }),
      downloadApplicantCv: new DownloadApplicantCvUseCase({ storage: privateStorage, uow: uow }),
    },
    notification: {
      list: new ListNotificationsUseCase({ notifications: repos.notifications, clock }),
      summary: new NotificationSummaryUseCase({ notifications: repos.notifications, clock }),
      markRead: new MarkNotificationReadUseCase({ notifications: repos.notifications, clock }),
      markAllRead: new MarkAllNotificationsReadUseCase({
        notifications: repos.notifications,
        clock,
      }),
      stream: new StreamNotificationsUseCase({
        subscriber: notificationHub,
        stopping: options.stopping,
      }),
    },
    inquiry: {
      submit: new SubmitInquiryUseCase({ ...privateDeps, uow: uow, clock }),
      list: new ListInquiriesUseCase({ uow: uow }),
      get: new GetInquiryUseCase({ uow: uow }),
      markRead: new MarkInquiryReadUseCase({ uow: uow, clock }),
      toggleStar: new ToggleInquiryStarUseCase({ uow: uow, clock }),
      markReplied: new MarkInquiryRepliedUseCase({ uow: uow, clock }),
      delete: new DeleteInquiryUseCase({ ...privateDeps, uow: uow }),
      downloadAttachment: new DownloadInquiryAttachmentUseCase({
        storage: privateStorage,
        uow: uow,
      }),
    },
    wishlist: {
      add: new AddWishlistItemUseCase({ uow, ids, catalog: publicCatalog }),
      list: new ListWishlistItemsUseCase({ uow, catalog: publicCatalog, storage }),
      remove: new RemoveWishlistItemUseCase({ uow }),
    },
    marketing: {
      createLead: new CreateLeadUseCase({ uow, ids }),
      listLeads: new ListLeadsUseCase({ leads: repos.leads }),
      deleteLead: new DeleteLeadUseCase({ leads: repos.leads }),
      subscribe: new SubscribeNewsletterUseCase({ uow, ids }),
      listSubscribers: new ListNewsletterSubscribersUseCase({ newsletter: repos.newsletter }),
      deleteSubscriber: new DeleteNewsletterSubscriberUseCase({ newsletter: repos.newsletter }),
    },
    dashboard: {
      getDashboard: new GetDashboardUseCase(dashboardDeps),
      getPending: new GetPendingTasksUseCase(dashboardDeps),
    },
    cms: {
      createPage: new CreatePageUseCase(pageWriteDeps),
      updatePage: new UpdatePageUseCase(pageWriteDeps),
      initUpload: new InitPageUploadUseCase(pageUploadDeps),
      putUploadPart: new PutPageUploadPartUseCase(pageUploadDeps),
      completeUpload: new CompletePageUploadUseCase(pageUploadDeps),
      abortUpload: new AbortPageUploadUseCase(pageUploadDeps),
      listPages: new ListPagesUseCase({ pages: repos.pages, storage }),
      getPage: new GetPageUseCase({ pages: repos.pages, storage }),
      listPublicPages: new ListPublicPagesUseCase({ pages: repos.pages, storage }),
    },
    marketplace: {
      template: new MarketplaceTemplateUseCase({ csv: csv }),
      stats: new MarketplaceStatsUseCase({ orders: repos.orders }),
      list: new ListMarketplaceOrdersUseCase({ orders: repos.orders }),
      log: new LogMarketplaceOrderUseCase({ clock, ids, uow }),
      importCsv: new ImportMarketplaceCsvUseCase({ clock, ids, uow, csv: csv }),
      delete: new DeleteMarketplaceOrderUseCase({ ids, uow }),
    },
    customer: {
      createCustomer: new CreateCustomerUseCase({ customers: repos.customers, ids, clock }),
      listCustomers: new ListCustomersUseCase({ customers: repos.customers, clock }),
      exportCustomersCsv: new ExportCustomersCsvUseCase({
        customers: repos.customers,
        clock,
        csv: csv,
      }),
      customerStats: new CustomerStatsUseCase({ customers: repos.customers, clock }),
      getCustomer: new GetCustomerUseCase({
        customers: repos.customers,
        orders: repos.orders,
        clock,
      }),
      updateCustomer: new UpdateCustomerUseCase({ customers: repos.customers }),
    },
    stock: {
      adjustBySku: new AdjustStockBySkuUseCase({ ids, uow }),
      bulkAdjust: new BulkAdjustStockUseCase({ ids, uow, csv }),
      bulkExample: new BulkAdjustExampleUseCase({ csv }),
      activity: new ListStockActivityUseCase({
        stockQuery,
        administrators: repos.administrators,
        userAccounts: repos.userAccounts,
      }),
      stats: new StockStatsUseCase({ stockQuery }),
      reorderList: new ListStockReorderUseCase({ stockQuery, storage }),
      skuStatus: new GetStockSkuStatusUseCase({ stockQuery }),
    },
    order: {
      calculateShipping: new CalculateShippingUseCase({ variants: repos.variants, shipping }),
      checkout: new CheckoutUseCase({
        variants: repos.variants,
        stock: repos.stock,
        customers: repos.customers,
        discounts: repos.discounts,
        newsletter: repos.newsletter,
        shipping,
        payments,
        tokens,
        clock,
        ids,
        uow,
        logger,
        paymentProvider: config.payment.provider,
        mailer,
        storefrontUrl: config.appPublicUrl.replace(/\/+$/, ""),
      }),
      handlePaymentNotification: new HandlePaymentNotificationUseCase({
        payments,
        clock,
        ids,
        uow,
        logger,
      }),
      track: new TrackOrderUseCase({ orders: repos.orders, tokens, clock }),
      listMyOrders: new ListMyOrdersUseCase({ orders: repos.orders }),
      getMyOrder: new GetMyOrderUseCase({ orders: repos.orders, clock }),
      listAdminOrders: new ListAdminOrdersUseCase({ orders: repos.orders }),
      getAdminOrder: new GetAdminOrderUseCase({
        orders: repos.orders,
        catalog: orderCatalog,
        storage,
      }),
      updateOrderStatus: new UpdateOrderStatusUseCase({
        clock,
        ids,
        uow,
        logger,
        catalog: orderCatalog,
        storage,
      }),
      stats: new OrderStatsUseCase({ orders: repos.orders }),
      createManual: new CreateManualOrderUseCase({
        variants: repos.variants,
        shipping: shipping,
        clock,
        ids,
        uow,
        catalog: orderCatalog,
        storage,
      }),
      updateDetails: new UpdateOrderDetailsUseCase({ uow, catalog: orderCatalog, storage }),
      markPacked: new MarkOrderPackedUseCase({ uow, catalog: orderCatalog, storage }),
      exportCsv: new ExportOrdersCsvUseCase({ orders: repos.orders, csv: csv }),
      invoices: new OrderInvoicesUseCase({ orders: repos.orders }),
      shippingLabels: new OrderShippingLabelsUseCase({
        orders: repos.orders,
        catalog: orderCatalog,
      }),
      searchVariants: new SearchOrderVariantsUseCase({ catalog: orderCatalog, storage }),
    },
    collection: {
      listCollections: new ListCollectionsUseCase({
        collections: repos.collections,
        media: repos.media,
      }),
      getCollection: new GetCollectionUseCase({
        collections: repos.collections,
        media: repos.media,
      }),
      collectionStats: new CollectionStatsUseCase({ collections: repos.collections }),
      createCollection: new CreateCollectionUseCase({
        collections: repos.collections,
        media: repos.media,
        uow,
        ids,
      }),
      updateCollection: new UpdateCollectionUseCase({
        collections: repos.collections,
        media: repos.media,
        uow,
        ids,
      }),
      deleteCollection: new DeleteCollectionUseCase({ collections: repos.collections }),
    },
    media: {
      createFolder: new CreateFolderUseCase({ folders: repos.folders, ids }),
      updateFolder: new UpdateFolderUseCase({ folders: repos.folders, uow }),
      deleteFolder: new DeleteFolderUseCase({ folders: repos.folders, uow }),
      uploadDirect: new UploadDirectUseCase(mediaUploadDeps),
      multipartInit: new MultipartInitUseCase(mediaUploadDeps),
      multipartPart: new MultipartPartUseCase({ media: repos.media, storage, detector }),
      multipartComplete: new MultipartCompleteUseCase({
        media: repos.media,
        storage,
        detector,
        limits: config.storage,
      }),
      multipartAbort: new MultipartAbortUseCase({ media: repos.media, storage }),
      browse: new BrowseMediaUseCase({ folders: repos.folders, media: repos.media }),
      getFile: new GetMediaFileUseCase({ media: repos.media }),
      downloadFile: new DownloadMediaFileUseCase({ media: repos.media, storage }),
      updateFile: new UpdateMediaFileUseCase({ media: repos.media, folders: repos.folders }),
      deleteFile: new DeleteMediaFileUseCase({ media: repos.media }),
    },
    access: {
      getMe: new GetMeUseCase(),
      issueCsrfToken: new IssueCsrfTokenUseCase({ csrf }),
      syncPermissions: new SyncPermissionsUseCase({ permissions: repos.permissions }),
      listPermissions: new ListPermissionsUseCase({ permissions: repos.permissions }),
      listRoles: new ListRolesUseCase({ roles: repos.roles }),
      getRole: new GetRoleUseCase({ roles: repos.roles }),
      createRole: new CreateRoleUseCase({
        roles: repos.roles,
        permissions: repos.permissions,
        uow,
      }),
      updateRole: new UpdateRoleUseCase({
        roles: repos.roles,
        permissions: repos.permissions,
        uow,
      }),
      deleteRole: new DeleteRoleUseCase({
        roles: repos.roles,
        administrators: repos.administrators,
        uow,
      }),
      listAdministrators: new ListAdministratorsUseCase({ administrators: repos.administrators }),
      getAdministrator: new GetAdministratorUseCase({ administrators: repos.administrators }),
      createAdministrator: new CreateAdministratorUseCase({
        administrators: repos.administrators,
        roles: repos.roles,
        hasher,
        uow,
      }),
      updateAdministrator: new UpdateAdministratorUseCase({
        administrators: repos.administrators,
        roles: repos.roles,
        hasher,
        uow,
      }),
      deleteAdministrator: new DeleteAdministratorUseCase({
        administrators: repos.administrators,
        uow,
      }),
      updateMyProfile: new UpdateMyProfileUseCase({
        administrators: repos.administrators,
        permissions: repos.permissions,
        uow,
      }),
    },
  };

  return {
    config,
    storage,
    logger,
    captcha,
    auth: {
      userHandler: (request) => userAuth.handler(request),
      adminHandler: (request) => adminAuth.handler(request),
      userSessions: new UserSessionReader(userAuth),
      adminResolver: new AdminSessionResolver({
        sessions: adminSessions,
        administrators: repos.administrators,
        permissions: repos.permissions,
      }),
      csrf,
    },
    useCases,
    async startup() {
      if (config.auth.cookieSameSite === "none") {
        logger.warn(
          { type: "system" },
          "cookie samesite=none is active: testing only, switch back to lax for production",
        );
      }
      await runAction(logger, useCases.access.syncPermissions, undefined, {
        actor: SYSTEM_ACTOR,
        requestId: "startup",
      });
    },
    async shutdown() {
      await pool.end();
    },
  };
}
