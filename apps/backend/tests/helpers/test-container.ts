import type { PermissionCode } from "@khena/shared";
import { AdminSessionResolver } from "../../src/application/access/admin-session.resolver";
import { CreateAdministratorUseCase } from "../../src/application/access/create-administrator.use-case";
import { CreateRoleUseCase } from "../../src/application/access/create-role.use-case";
import { DeleteAdministratorUseCase } from "../../src/application/access/delete-administrator.use-case";
import { DeleteRoleUseCase } from "../../src/application/access/delete-role.use-case";
import { GetAdministratorUseCase } from "../../src/application/access/get-administrator.use-case";
import { GetMeUseCase } from "../../src/application/access/get-me.use-case";
import { GetRoleUseCase } from "../../src/application/access/get-role.use-case";
import { IssueCsrfTokenUseCase } from "../../src/application/access/issue-csrf-token.use-case";
import { ListAdministratorsUseCase } from "../../src/application/access/list-administrators.use-case";
import { ListPermissionsUseCase } from "../../src/application/access/list-permissions.use-case";
import { ListRolesUseCase } from "../../src/application/access/list-roles.use-case";
import { SyncPermissionsUseCase } from "../../src/application/access/sync-permissions.use-case";
import { UpdateAdministratorUseCase } from "../../src/application/access/update-administrator.use-case";
import { UpdateMyProfileUseCase } from "../../src/application/access/update-my-profile.use-case";
import { UpdateRoleUseCase } from "../../src/application/access/update-role.use-case";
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
} from "../../src/application/career/career-use-cases";
import { AdjustStockUseCase } from "../../src/application/catalog/adjust-stock.use-case";
import {
  CreateCareInstructionUseCase,
  DeleteCareInstructionUseCase,
  ListCareInstructionsUseCase,
  SeedDefaultCareInstructionsUseCase,
  UpdateCareInstructionUseCase,
} from "../../src/application/catalog/care-instruction-use-cases";
import { CategoryStatsUseCase } from "../../src/application/catalog/category-stats.use-case";
import { CountPublicCategoryProductsUseCase } from "../../src/application/catalog/count-public-category-products.use-case";
import { CreateCategoryUseCase } from "../../src/application/catalog/create-category.use-case";
import { CreateColorUseCase } from "../../src/application/catalog/create-color.use-case";
import { CreateProductUseCase } from "../../src/application/catalog/create-product.use-case";
import { CreateVariantUseCase } from "../../src/application/catalog/create-variant.use-case";
import { DeleteCategoryUseCase } from "../../src/application/catalog/delete-category.use-case";
import { DeleteColorUseCase } from "../../src/application/catalog/delete-color.use-case";
import { DeleteProductUseCase } from "../../src/application/catalog/delete-product.use-case";
import { DeleteProductImageUseCase } from "../../src/application/catalog/delete-product-image.use-case";
import { DeleteVariantUseCase } from "../../src/application/catalog/delete-variant.use-case";
import { DuplicateProductUseCase } from "../../src/application/catalog/duplicate-product.use-case";
import {
  CreateFinishUseCase,
  DeleteFinishUseCase,
  ListFinishesUseCase,
} from "../../src/application/catalog/finish-use-cases";
import { GetCategoryUseCase } from "../../src/application/catalog/get-category.use-case";
import { GetColorUseCase } from "../../src/application/catalog/get-color.use-case";
import { GetProductUseCase } from "../../src/application/catalog/get-product.use-case";
import {
  GetPublicProductByIdUseCase,
  GetPublicProductUseCase,
} from "../../src/application/catalog/get-public-product.use-case";
import { ListCategoriesUseCase } from "../../src/application/catalog/list-categories.use-case";
import { ListColorsUseCase } from "../../src/application/catalog/list-colors.use-case";
import { ListProductsUseCase } from "../../src/application/catalog/list-products.use-case";
import { ListPublicCategoriesUseCase } from "../../src/application/catalog/list-public-categories.use-case";
import { ListPublicCollectionsUseCase } from "../../src/application/catalog/list-public-collections.use-case";
import { ListPublicProductsUseCase } from "../../src/application/catalog/list-public-products.use-case";
import { ListRelatedPublicProductsUseCase } from "../../src/application/catalog/list-related-public-products.use-case";
import { ListStockMovementsUseCase } from "../../src/application/catalog/list-stock-movements.use-case";
import {
  ExportProductsCsvUseCase,
  ImportProductsCsvUseCase,
} from "../../src/application/catalog/product-csv-use-cases";
import { ProductStatsUseCase } from "../../src/application/catalog/product-stats.use-case";
import {
  CreateRoomTypeUseCase,
  DeleteRoomTypeUseCase,
  ListRoomTypesUseCase,
  UpdateRoomTypeUseCase,
} from "../../src/application/catalog/room-type-use-cases";
import {
  GetStockSkuStatusUseCase,
  ListStockActivityUseCase,
  ListStockReorderUseCase,
  StockStatsUseCase,
} from "../../src/application/catalog/stock-report-use-cases";
import {
  AdjustStockBySkuUseCase,
  BulkAdjustExampleUseCase,
  BulkAdjustStockUseCase,
} from "../../src/application/catalog/stock-sku-use-cases";
import { UpdateCategoryUseCase } from "../../src/application/catalog/update-category.use-case";
import { UpdateColorUseCase } from "../../src/application/catalog/update-color.use-case";
import { UpdateProductUseCase } from "../../src/application/catalog/update-product.use-case";
import { UpdateProductImageUseCase } from "../../src/application/catalog/update-product-image.use-case";
import { UpdateVariantUseCase } from "../../src/application/catalog/update-variant.use-case";
import { UploadProductImagesUseCase } from "../../src/application/catalog/upload-product-images.use-case";
import {
  AbortPageUploadUseCase,
  CompletePageUploadUseCase,
  InitPageUploadUseCase,
  PutPageUploadPartUseCase,
} from "../../src/application/cms/page-upload-use-cases";
import {
  CreatePageUseCase,
  GetPageUseCase,
  ListPagesUseCase,
  ListPublicPagesUseCase,
  UpdatePageUseCase,
} from "../../src/application/cms/page-use-cases";
import {
  CollectionStatsUseCase,
  CreateCollectionUseCase,
  DeleteCollectionUseCase,
  GetCollectionUseCase,
  ListCollectionsUseCase,
  UpdateCollectionUseCase,
} from "../../src/application/collection/collection-use-cases";
import {
  CreateCustomerUseCase,
  CustomerStatsUseCase,
  ExportCustomersCsvUseCase,
  GetCustomerUseCase,
  ListCustomersUseCase,
  UpdateCustomerUseCase,
} from "../../src/application/customer/customer-use-cases";
import {
  GetDashboardUseCase,
  GetPendingTasksUseCase,
} from "../../src/application/dashboard/dashboard-use-cases";
import {
  CreateDiscountUseCase,
  DeleteDiscountUseCase,
  DiscountStatsUseCase,
  GetDiscountUseCase,
  ListDiscountsUseCase,
  UpdateDiscountUseCase,
} from "../../src/application/discount/discount-use-cases";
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
} from "../../src/application/inquiry/inquiry-use-cases";
import { RecordClientLogsUseCase } from "../../src/application/logging/record-client-logs.use-case";
import {
  BrowseMediaUseCase,
  DeleteMediaFileUseCase,
  DownloadMediaFileUseCase,
  GetMediaFileUseCase,
  UpdateMediaFileUseCase,
} from "../../src/application/media/browse-and-file-use-cases";
import {
  CreateFolderUseCase,
  DeleteFolderUseCase,
  UpdateFolderUseCase,
} from "../../src/application/media/folder-use-cases";
import {
  MultipartAbortUseCase,
  MultipartCompleteUseCase,
  MultipartInitUseCase,
  MultipartPartUseCase,
  UploadDirectUseCase,
} from "../../src/application/media/upload-use-cases";
import {
  ListNotificationsUseCase,
  MarkAllNotificationsReadUseCase,
  MarkNotificationReadUseCase,
  NotificationSummaryUseCase,
  StreamNotificationsUseCase,
} from "../../src/application/notification/notification-use-cases";
import { CalculateShippingUseCase } from "../../src/application/order/calculate-shipping.use-case";
import { CheckoutUseCase } from "../../src/application/order/checkout.use-case";
import {
  DeliveryStatsUseCase,
  ListDeliveriesUseCase,
  ListOverdueDeliveriesUseCase,
} from "../../src/application/order/delivery-use-cases";
import { GetAdminOrderUseCase } from "../../src/application/order/get-admin-order.use-case";
import { GetMyOrderUseCase } from "../../src/application/order/get-my-order.use-case";
import { HandlePaymentNotificationUseCase } from "../../src/application/order/handle-payment-notification.use-case";
import { ListAdminOrdersUseCase } from "../../src/application/order/list-admin-orders.use-case";
import { ListMyOrdersUseCase } from "../../src/application/order/list-my-orders.use-case";
import {
  DeleteMarketplaceOrderUseCase,
  ImportMarketplaceCsvUseCase,
  ListMarketplaceOrdersUseCase,
  LogMarketplaceOrderUseCase,
  MarketplaceStatsUseCase,
  MarketplaceTemplateUseCase,
} from "../../src/application/order/marketplace-use-cases";
import {
  CreateManualOrderUseCase,
  ExportOrdersCsvUseCase,
  MarkOrderPackedUseCase,
  OrderInvoicesUseCase,
  OrderShippingLabelsUseCase,
  OrderStatsUseCase,
  SearchOrderVariantsUseCase,
  UpdateOrderDetailsUseCase,
} from "../../src/application/order/order-admin-use-cases";
import { CreatePosOrderUseCase } from "../../src/application/order/pos-use-cases";
import { TrackOrderUseCase } from "../../src/application/order/track-order.use-case";
import { UpdateOrderStatusUseCase } from "../../src/application/order/update-order-status.use-case";
import type { AdminAuthSession, UserSession } from "../../src/application/ports/auth-session.port";
import type { DatabaseHealth } from "../../src/application/ports/health.port";
import { ValidatePromoUseCase } from "../../src/application/promo/evaluate-promo-for-cart";
import {
  CreatePurchaseOrderDraftUseCase,
  CreatePurchaseOrderUseCase,
  DeletePurchaseOrderUseCase,
  GetPurchaseOrderUseCase,
  ListPurchaseOrdersUseCase,
  PurchaseOrderStatsUseCase,
  UpdatePurchaseOrderUseCase,
} from "../../src/application/purchasing/purchase-order-use-cases";
import {
  CreateSupplierUseCase,
  DeleteSupplierUseCase,
  GetSupplierUseCase,
  ListSuppliersUseCase,
  UpdateSupplierUseCase,
} from "../../src/application/purchasing/supplier-use-cases";
import { CheckHealthUseCase } from "../../src/application/system/check-health.use-case";
import {
  AddWishlistItemUseCase,
  ListWishlistItemsUseCase,
  RemoveWishlistItemUseCase,
} from "../../src/application/wishlist/wishlist-use-cases";
import type { AppConfig, Container } from "../../src/container";
import { NodeCsvCodec } from "../../src/infrastructure/csv/csv-codec";
import { InMemoryNotificationHub } from "../../src/infrastructure/notification/in-memory-notification-hub";
import { FakePaymentGateway } from "../../src/infrastructure/payment/fake-payment-gateway";
import { PdfLibInspector } from "../../src/infrastructure/pdf/pdf-lib-inspector";
import { CryptoSecureTokens } from "../../src/infrastructure/security/crypto-secure-tokens";
import { FakeShippingRateProvider } from "../../src/infrastructure/shipping/fake-shipping-rate-provider";
import { FakeCaptchaVerifier } from "../fakes/fake-captcha-verifier";
import { FakeClock } from "../fakes/fake-clock";
import { FakeCsrfTokens } from "../fakes/fake-csrf-tokens";
import { FakeFileTypeDetector } from "../fakes/fake-file-type-detector";
import { FakePasswordHasher } from "../fakes/fake-password-hasher";
import { FakeSessionReader } from "../fakes/fake-session-reader";
import { InMemoryDashboardQuery } from "../fakes/in-memory-dashboard.query";
import { InMemoryFileStorage } from "../fakes/in-memory-file-storage";
import { InMemoryLogger } from "../fakes/in-memory-logger";
import { InMemoryMailer } from "../fakes/in-memory-mailer";
import { InMemoryOrderCatalogQuery } from "../fakes/in-memory-order-catalog.query";
import { InMemoryPrivateFileStorage } from "../fakes/in-memory-private-file-storage";
import { InMemoryPublicCatalogQuery } from "../fakes/in-memory-public-catalog.query";
import { InMemoryStockQuery } from "../fakes/in-memory-stock.query";
import { createFakeAccess } from "./fake-access";

/** Id berbentuk UUID (controller memvalidasi format uuid pada :id), tapi tetap unik per pemanggilan. */
class UuidLikeIds {
  next() {
    return crypto.randomUUID();
  }
}

export const TEST_CONFIG: AppConfig = {
  nodeEnv: "test",
  port: 5100,
  databaseUrl: "postgres://test:test@localhost:5433/khena_test",
  log: { level: "silent", dir: "./logs" },
  appPublicUrl: "http://localhost:3100",
  adminAppUrl: "http://localhost:5174",
  trustProxy: false,
  storage: {
    endpoint: "http://localhost:9010",
    region: "us-east-1",
    bucket: "khena-media-test",
    privateBucket: "khena-private-test",
    accessKeyId: "minioadmin",
    secretAccessKey: "minioadmin",
    publicBaseUrl: "http://localhost:9010/khena-media-test",
    maxDirectUploadBytes: 10 * 1024 * 1024,
    maxMultipartUploadBytes: 500 * 1024 * 1024,
  },
  shipping: {
    provider: "fake",
    biteshipApiKey: "",
    biteshipBaseUrl: "https://api.biteship.com",
    originPostalCode: "40111",
  },
  payment: {
    provider: "fake",
    midtransServerKey: "test-server-key",
    midtransIsProduction: false,
    finishRedirectUrl: "http://localhost:3100/checkout/selesai",
  },
  mail: {
    driver: "outbox",
    from: "Khena <no-reply@khena.test>",
    outboxDir: "./.mail-outbox",
    timeoutMs: 10_000,
  },
  captcha: { secretKey: "test-turnstile-secret", timeoutMs: 1_000 },
  auth: {
    baseUrl: "http://localhost:5100",
    userSecret: "test-user-secret-dummy-0123456789abcdef",
    adminSecret: "test-admin-secret-dummy-0123456789abcdef",
    csrfSecret: "test-csrf-secret-dummy-0123456789abcdef",
    cookieSecure: false,
    cookieSameSite: "lax",
  },
};

export interface TestContainerOverrides {
  config?: Partial<AppConfig>;
  database?: DatabaseHealth;
}

/**
 * Container lengkap berisi fake. Setiap instruksi yang menambah use case wajib
 * menambahkannya di sini juga.
 */
export function createTestContainer(overrides: TestContainerOverrides = {}) {
  const logger = new InMemoryLogger();
  const database = overrides.database ?? { ping: async () => true };
  const access = createFakeAccess();
  const adminSession = new FakeSessionReader<AdminAuthSession>();
  const userSession = new FakeSessionReader<UserSession>();
  const csrf = new FakeCsrfTokens();
  const hasher = new FakePasswordHasher();
  const uow = access.uow;
  const notificationHub = new InMemoryNotificationHub(logger);
  const ids = new UuidLikeIds();
  const storage = new InMemoryFileStorage();
  const privateStorage = new InMemoryPrivateFileStorage();
  const detector = new FakeFileTypeDetector();
  const clock = new FakeClock(new Date("2026-12-09T10:00:00.000Z"));
  const pageUploadDeps = {
    uploads: access.pageUploads,
    storage,
    detector,
    ids,
    limits: TEST_CONFIG.storage,
  };
  const pageWriteDeps = {
    pages: access.pages,
    uploads: access.pageUploads,
    storage,
    detector,
    ids,
    logger,
    pdf: new PdfLibInspector(),
    clock,
  };
  const privateDeps = { storage: privateStorage, detector, ids, logger };
  const jobDeps = {
    jobs: access.jobs,
    departments: access.departments,
    employmentTypes: access.employmentTypes,
    ids,
  };
  const tokens = new CryptoSecureTokens();
  const shipping = new FakeShippingRateProvider();
  const payments = new FakePaymentGateway({
    serverKey: "test-server-key",
    finishRedirectUrl: "http://localhost:3100/checkout/selesai",
  });
  const publicCatalog = new InMemoryPublicCatalogQuery(access.catalogStore, access.mediaStore);
  const stockQuery = new InMemoryStockQuery(access.catalogStore);
  const dashboardQuery = new InMemoryDashboardQuery();
  const dashboardDeps = {
    dashboard: dashboardQuery,
    stock: stockQuery,
    storage,
    clock,
  };
  const orderCatalog = new InMemoryOrderCatalogQuery(access.catalogStore);
  const csvCodec = new NodeCsvCodec();
  const catalogDeps = {
    products: access.products,
    variants: access.variants,
    stock: access.stock,
    productImages: access.productImages,
    media: access.media,
    careInstructions: access.careInstructions,
    collections: access.collections,
    categories: access.categories,
    colors: access.colors,
    ids,
    uow,
    storage,
    csv: new NodeCsvCodec(),
  };

  const mediaUploadDeps = {
    folders: access.folders,
    media: access.media,
    storage,
    detector,
    ids,
    clock,
    logger,
    limits: TEST_CONFIG.storage,
  };

  const captcha = new FakeCaptchaVerifier();
  // Handler better-auth palsu: mencatat request yang diteruskan dan membalas `response`.
  const handlers = {
    user: { calls: [] as Request[], response: () => Response.json({ handler: "user" }) },
    admin: { calls: [] as Request[], response: () => Response.json({ handler: "admin" }) },
  };

  const container = {
    config: { ...TEST_CONFIG, ...overrides.config },
    storage,
    logger,
    captcha,
    auth: {
      userHandler: async (request: Request) => {
        handlers.user.calls.push(request);
        return handlers.user.response();
      },
      adminHandler: async (request: Request) => {
        handlers.admin.calls.push(request);
        return handlers.admin.response();
      },
      userSessions: userSession,
      adminResolver: new AdminSessionResolver({
        sessions: adminSession,
        administrators: access.administrators,
        permissions: access.permissions,
      }),
      csrf,
    },
    useCases: {
      system: { checkHealth: new CheckHealthUseCase({ database }) },
      logging: { recordClientLogs: new RecordClientLogsUseCase({ logger }) },
      catalog: {
        listCategories: new ListCategoriesUseCase({ categories: access.categories }),
        getCategory: new GetCategoryUseCase({ categories: access.categories }),
        createCategory: new CreateCategoryUseCase({
          categories: access.categories,
          roomTypes: access.roomTypes,
          ids,
        }),
        updateCategory: new UpdateCategoryUseCase({
          categories: access.categories,
          roomTypes: access.roomTypes,
        }),
        deleteCategory: new DeleteCategoryUseCase({ categories: access.categories }),
        listPublicCategories: new ListPublicCategoriesUseCase({ catalog: publicCatalog }),
        countPublicCategoryProducts: new CountPublicCategoryProductsUseCase({
          catalog: publicCatalog,
        }),
        categoryStats: new CategoryStatsUseCase({ categories: access.categories }),
        listRoomTypes: new ListRoomTypesUseCase({ roomTypes: access.roomTypes }),
        createRoomType: new CreateRoomTypeUseCase({ roomTypes: access.roomTypes, ids }),
        updateRoomType: new UpdateRoomTypeUseCase({ roomTypes: access.roomTypes }),
        deleteRoomType: new DeleteRoomTypeUseCase({ roomTypes: access.roomTypes }),
        listFinishes: new ListFinishesUseCase({ finishes: access.finishes }),
        createFinish: new CreateFinishUseCase({ finishes: access.finishes, ids }),
        deleteFinish: new DeleteFinishUseCase({ finishes: access.finishes }),
        listCareInstructions: new ListCareInstructionsUseCase({
          careInstructions: access.careInstructions,
        }),
        createCareInstruction: new CreateCareInstructionUseCase({
          careInstructions: access.careInstructions,
          ids,
        }),
        updateCareInstruction: new UpdateCareInstructionUseCase({
          careInstructions: access.careInstructions,
        }),
        deleteCareInstruction: new DeleteCareInstructionUseCase({
          careInstructions: access.careInstructions,
        }),
        seedDefaultCareInstructions: new SeedDefaultCareInstructionsUseCase({
          careInstructions: access.careInstructions,
          ids,
        }),
        listColors: new ListColorsUseCase({ colors: access.colors, media: access.media }),
        getColor: new GetColorUseCase({ colors: access.colors, media: access.media }),
        createColor: new CreateColorUseCase({
          colors: access.colors,
          finishes: access.finishes,
          media: access.media,
          ids,
        }),
        updateColor: new UpdateColorUseCase({
          colors: access.colors,
          finishes: access.finishes,
          media: access.media,
        }),
        deleteColor: new DeleteColorUseCase({ colors: access.colors }),
        productStats: new ProductStatsUseCase({ products: access.products }),
        exportProductsCsv: new ExportProductsCsvUseCase({ ...catalogDeps }),
        listProducts: new ListProductsUseCase({ products: access.products, storage }),
        getProduct: new GetProductUseCase(catalogDeps),
        createProduct: new CreateProductUseCase(catalogDeps),
        duplicateProduct: new DuplicateProductUseCase(catalogDeps),
        importProductsCsv: new ImportProductsCsvUseCase({
          ...catalogDeps,
          createProduct: new CreateProductUseCase(catalogDeps),
        }),
        updateProduct: new UpdateProductUseCase(catalogDeps),
        deleteProduct: new DeleteProductUseCase({ products: access.products, uow }),
        createVariant: new CreateVariantUseCase({
          ...catalogDeps,
          colors: access.colors,
          ids,
          uow,
        }),
        updateVariant: new UpdateVariantUseCase({ ...catalogDeps, colors: access.colors }),
        deleteVariant: new DeleteVariantUseCase({
          products: access.products,
          variants: access.variants,
        }),
        adjustStock: new AdjustStockUseCase({ ids, uow }),
        listStockMovements: new ListStockMovementsUseCase({
          variants: access.variants,
          stock: access.stock,
        }),
        uploadProductImages: new UploadProductImagesUseCase({
          products: access.products,
          variants: access.variants,
          storage,
          detector,
          ids,
          uow,
          logger,
        }),
        updateProductImage: new UpdateProductImageUseCase({
          productImages: access.productImages,
          variants: access.variants,
          storage,
        }),
        deleteProductImage: new DeleteProductImageUseCase({ productImages: access.productImages }),
        listPublicProducts: new ListPublicProductsUseCase({ catalog: publicCatalog, storage }),
        getPublicProduct: new GetPublicProductUseCase({ catalog: publicCatalog, storage }),
        getPublicProductById: new GetPublicProductByIdUseCase({ catalog: publicCatalog, storage }),
        listRelatedPublicProducts: new ListRelatedPublicProductsUseCase({
          catalog: publicCatalog,
          storage,
        }),
        listPublicCollections: new ListPublicCollectionsUseCase({
          catalog: publicCatalog,
          storage,
        }),
      },
      purchasing: {
        createSupplier: new CreateSupplierUseCase({ suppliers: access.suppliers, ids }),
        listSuppliers: new ListSuppliersUseCase({ suppliers: access.suppliers }),
        getSupplier: new GetSupplierUseCase({ suppliers: access.suppliers }),
        updateSupplier: new UpdateSupplierUseCase({ suppliers: access.suppliers }),
        deleteSupplier: new DeleteSupplierUseCase({
          suppliers: access.suppliers,
          purchaseOrders: access.purchaseOrders,
        }),
        createPurchaseOrder: new CreatePurchaseOrderUseCase({ ids, uow }),
        createPurchaseOrderDraft: new CreatePurchaseOrderDraftUseCase({ ids, uow }),
        listPurchaseOrders: new ListPurchaseOrdersUseCase({
          purchaseOrders: access.purchaseOrders,
        }),
        purchaseOrderStats: new PurchaseOrderStatsUseCase({
          purchaseOrders: access.purchaseOrders,
          suppliers: access.suppliers,
        }),
        getPurchaseOrder: new GetPurchaseOrderUseCase({ purchaseOrders: access.purchaseOrders }),
        updatePurchaseOrder: new UpdatePurchaseOrderUseCase({ ids, uow, clock }),
        deletePurchaseOrder: new DeletePurchaseOrderUseCase({ uow }),
      },
      discount: {
        createDiscount: new CreateDiscountUseCase({ discounts: access.discounts, ids, clock }),
        listDiscounts: new ListDiscountsUseCase({ discounts: access.discounts, clock }),
        discountStats: new DiscountStatsUseCase({ discounts: access.discounts, clock }),
        getDiscount: new GetDiscountUseCase({ discounts: access.discounts, clock }),
        updateDiscount: new UpdateDiscountUseCase({ discounts: access.discounts, clock }),
        deleteDiscount: new DeleteDiscountUseCase({ discounts: access.discounts }),
      },
      pos: {
        create: new CreatePosOrderUseCase({
          variants: access.variants,
          administrators: access.repos.administrators,
          clock,
          ids,
          uow,
        }),
      },
      delivery: {
        stats: new DeliveryStatsUseCase({ orders: access.orders, clock }),
        list: new ListDeliveriesUseCase({ orders: access.orders, clock }),
        overdue: new ListOverdueDeliveriesUseCase({ orders: access.orders, clock }),
      },
      career: {
        listDepartments: new ListDepartmentsUseCase({ departments: access.departments }),
        listEmploymentTypes: new ListEmploymentTypesUseCase({
          employmentTypes: access.employmentTypes,
        }),
        createDepartment: new CreateNamedRefUseCase(
          { refs: access.departments, ids },
          DEPARTMENT_KIND,
        ),
        updateDepartment: new UpdateNamedRefUseCase(
          { refs: access.departments, ids },
          DEPARTMENT_KIND,
        ),
        deleteDepartment: new DeleteNamedRefUseCase(
          { refs: access.departments, ids },
          DEPARTMENT_KIND,
        ),
        createEmploymentType: new CreateNamedRefUseCase(
          { refs: access.employmentTypes, ids },
          EMPLOYMENT_TYPE_KIND,
        ),
        updateEmploymentType: new UpdateNamedRefUseCase(
          { refs: access.employmentTypes, ids },
          EMPLOYMENT_TYPE_KIND,
        ),
        deleteEmploymentType: new DeleteNamedRefUseCase(
          { refs: access.employmentTypes, ids },
          EMPLOYMENT_TYPE_KIND,
        ),
        createJob: new CreateJobUseCase(jobDeps),
        updateJob: new UpdateJobUseCase(jobDeps),
        listJobs: new ListJobsUseCase({ jobs: access.jobs }),
        jobSummary: new JobSummaryUseCase({ jobs: access.jobs }),
        getJob: new GetJobUseCase({ jobs: access.jobs }),
        deleteJob: new DeleteJobUseCase({ jobs: access.jobs }),
        listPublicJobs: new ListPublicJobsUseCase({ jobs: access.jobs }),
        getPublicJob: new GetPublicJobUseCase({ jobs: access.jobs }),
        apply: new ApplyToJobUseCase({ ...privateDeps, jobs: access.jobs, uow: uow }),
        listApplicants: new ListApplicantsUseCase({ uow: uow }),
        deleteApplicant: new DeleteApplicantUseCase({ ...privateDeps, uow: uow }),
        downloadApplicantCv: new DownloadApplicantCvUseCase({ storage: privateStorage, uow: uow }),
      },
      notification: {
        list: new ListNotificationsUseCase({ notifications: access.notifications, clock }),
        summary: new NotificationSummaryUseCase({ notifications: access.notifications, clock }),
        markRead: new MarkNotificationReadUseCase({ notifications: access.notifications, clock }),
        markAllRead: new MarkAllNotificationsReadUseCase({
          notifications: access.notifications,
          clock,
        }),
        stream: new StreamNotificationsUseCase({ subscriber: notificationHub }),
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
        listLeads: new ListLeadsUseCase({ leads: access.leads }),
        deleteLead: new DeleteLeadUseCase({ leads: access.leads }),
        subscribe: new SubscribeNewsletterUseCase({ uow, ids }),
        listSubscribers: new ListNewsletterSubscribersUseCase({ newsletter: access.newsletter }),
        deleteSubscriber: new DeleteNewsletterSubscriberUseCase({ newsletter: access.newsletter }),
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
        listPages: new ListPagesUseCase({ pages: access.pages, storage }),
        getPage: new GetPageUseCase({ pages: access.pages, storage }),
        listPublicPages: new ListPublicPagesUseCase({ pages: access.pages, storage }),
      },
      marketplace: {
        template: new MarketplaceTemplateUseCase({ csv: csvCodec }),
        stats: new MarketplaceStatsUseCase({ orders: access.orders }),
        list: new ListMarketplaceOrdersUseCase({ orders: access.orders }),
        log: new LogMarketplaceOrderUseCase({ clock, ids, uow }),
        importCsv: new ImportMarketplaceCsvUseCase({ clock, ids, uow, csv: csvCodec }),
        delete: new DeleteMarketplaceOrderUseCase({ ids, uow }),
      },
      promo: {
        validate: new ValidatePromoUseCase({
          variants: access.variants,
          discounts: access.discounts,
          customers: access.customers,
          newsletter: access.newsletter,
          clock,
        }),
      },
      customer: {
        createCustomer: new CreateCustomerUseCase({ customers: access.customers, ids, clock }),
        listCustomers: new ListCustomersUseCase({ customers: access.customers, clock }),
        exportCustomersCsv: new ExportCustomersCsvUseCase({
          customers: access.customers,
          clock,
          csv: csvCodec,
        }),
        customerStats: new CustomerStatsUseCase({ customers: access.customers, clock }),
        getCustomer: new GetCustomerUseCase({
          customers: access.customers,
          orders: access.orders,
          clock,
        }),
        updateCustomer: new UpdateCustomerUseCase({ customers: access.customers }),
      },
      stock: {
        adjustBySku: new AdjustStockBySkuUseCase({ ids, uow }),
        bulkAdjust: new BulkAdjustStockUseCase({ ids, uow, csv: csvCodec }),
        bulkExample: new BulkAdjustExampleUseCase({ csv: csvCodec }),
        activity: new ListStockActivityUseCase({
          stockQuery,
          administrators: access.repos.administrators,
          userAccounts: access.repos.userAccounts,
        }),
        stats: new StockStatsUseCase({ stockQuery }),
        reorderList: new ListStockReorderUseCase({ stockQuery, storage }),
        skuStatus: new GetStockSkuStatusUseCase({ stockQuery }),
      },
      order: {
        calculateShipping: new CalculateShippingUseCase({ variants: access.variants, shipping }),
        checkout: new CheckoutUseCase({
          variants: access.variants,
          stock: access.stock,
          customers: access.customers,
          discounts: access.discounts,
          newsletter: access.newsletter,
          shipping,
          payments,
          tokens,
          clock,
          ids,
          uow,
          logger,
          paymentProvider: "fake",
          mailer: new InMemoryMailer(),
          storefrontUrl: "http://localhost:3100",
        }),
        handlePaymentNotification: new HandlePaymentNotificationUseCase({
          payments,
          clock,
          ids,
          uow,
          logger,
        }),
        track: new TrackOrderUseCase({ orders: access.orders, tokens, clock }),
        listMyOrders: new ListMyOrdersUseCase({ orders: access.orders }),
        getMyOrder: new GetMyOrderUseCase({ orders: access.orders, clock }),
        listAdminOrders: new ListAdminOrdersUseCase({ orders: access.orders }),
        getAdminOrder: new GetAdminOrderUseCase({
          orders: access.orders,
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
        stats: new OrderStatsUseCase({ orders: access.orders }),
        createManual: new CreateManualOrderUseCase({
          variants: access.variants,
          shipping: shipping,
          clock,
          ids,
          uow,
          catalog: orderCatalog,
          storage,
        }),
        updateDetails: new UpdateOrderDetailsUseCase({ uow, catalog: orderCatalog, storage }),
        markPacked: new MarkOrderPackedUseCase({ uow, catalog: orderCatalog, storage }),
        exportCsv: new ExportOrdersCsvUseCase({ orders: access.orders, csv: csvCodec }),
        invoices: new OrderInvoicesUseCase({ orders: access.orders }),
        shippingLabels: new OrderShippingLabelsUseCase({
          orders: access.orders,
          catalog: orderCatalog,
        }),
        searchVariants: new SearchOrderVariantsUseCase({ catalog: orderCatalog, storage }),
      },
      collection: {
        listCollections: new ListCollectionsUseCase({
          collections: access.collections,
          media: access.media,
        }),
        getCollection: new GetCollectionUseCase({
          collections: access.collections,
          media: access.media,
        }),
        collectionStats: new CollectionStatsUseCase({ collections: access.collections }),
        createCollection: new CreateCollectionUseCase({
          collections: access.collections,
          media: access.media,
          uow,
          ids,
        }),
        updateCollection: new UpdateCollectionUseCase({
          collections: access.collections,
          media: access.media,
          uow,
          ids,
        }),
        deleteCollection: new DeleteCollectionUseCase({ collections: access.collections }),
      },
      media: {
        createFolder: new CreateFolderUseCase({ folders: access.folders, ids }),
        updateFolder: new UpdateFolderUseCase({ folders: access.folders, uow }),
        deleteFolder: new DeleteFolderUseCase({ folders: access.folders, uow }),
        uploadDirect: new UploadDirectUseCase(mediaUploadDeps),
        multipartInit: new MultipartInitUseCase(mediaUploadDeps),
        multipartPart: new MultipartPartUseCase({ media: access.media, storage, detector }),
        multipartComplete: new MultipartCompleteUseCase({
          media: access.media,
          storage,
          detector,
          limits: TEST_CONFIG.storage,
        }),
        multipartAbort: new MultipartAbortUseCase({ media: access.media, storage }),
        browse: new BrowseMediaUseCase({ folders: access.folders, media: access.media }),
        getFile: new GetMediaFileUseCase({ media: access.media }),
        downloadFile: new DownloadMediaFileUseCase({ media: access.media, storage }),
        updateFile: new UpdateMediaFileUseCase({ media: access.media, folders: access.folders }),
        deleteFile: new DeleteMediaFileUseCase({ media: access.media }),
      },
      access: {
        getMe: new GetMeUseCase(),
        issueCsrfToken: new IssueCsrfTokenUseCase({ csrf }),
        syncPermissions: new SyncPermissionsUseCase({ permissions: access.permissions }),
        listPermissions: new ListPermissionsUseCase({ permissions: access.permissions }),
        listRoles: new ListRolesUseCase({ roles: access.roles }),
        getRole: new GetRoleUseCase({ roles: access.roles }),
        createRole: new CreateRoleUseCase({
          roles: access.roles,
          permissions: access.permissions,
          uow,
        }),
        updateRole: new UpdateRoleUseCase({
          roles: access.roles,
          permissions: access.permissions,
          uow,
        }),
        deleteRole: new DeleteRoleUseCase({
          roles: access.roles,
          administrators: access.administrators,
          uow,
        }),
        listAdministrators: new ListAdministratorsUseCase({
          administrators: access.administrators,
        }),
        getAdministrator: new GetAdministratorUseCase({ administrators: access.administrators }),
        createAdministrator: new CreateAdministratorUseCase({
          administrators: access.administrators,
          roles: access.roles,
          hasher,
          uow,
        }),
        updateAdministrator: new UpdateAdministratorUseCase({
          administrators: access.administrators,
          roles: access.roles,
          hasher,
          uow,
        }),
        deleteAdministrator: new DeleteAdministratorUseCase({
          administrators: access.administrators,
          uow,
        }),
        updateMyProfile: new UpdateMyProfileUseCase({
          administrators: access.administrators,
          permissions: access.permissions,
          uow,
        }),
      },
    },
    async startup() {},
    async shutdown() {},
  } satisfies Container;

  return {
    ...container,
    logger,
    fakes: {
      access,
      captcha,
      adminSession,
      userSession,
      handlers,
      csrf,
      storage,
      privateStorage,
      clock,
      dashboardQuery,
      notificationHub,
    },
  };
}

export type TestContainer = ReturnType<typeof createTestContainer>;

/**
 * Membuat admin dengan role berisi `permissions` dan menjadikannya admin yang sedang login.
 * Mengembalikan header Cookie + X-CSRF-Token yang valid untuk request mutasi.
 */
export function signInAdmin(container: TestContainer, permissions: PermissionCode[]) {
  const { access, adminSession, csrf } = container.fakes;
  const permissionIds = access.store.permissions
    .filter((p) => permissions.includes(p.code))
    .map((p) => p.id);
  const role = access.roles.seed({ name: `Role ${access.store.roles.length + 1}`, permissionIds });
  const admin = access.administrators.seed({
    name: "Admin Uji",
    email: `admin${access.store.administrators.length + 1}@khena.local`,
    roleId: role.id,
  });
  const sessionId = crypto.randomUUID();
  adminSession.session = { sessionId, authUserId: admin.authUserId ?? "" };
  const token = csrf.issue(sessionId);
  return {
    admin,
    role,
    sessionId,
    /** Header untuk GET. */
    read: { cookie: "khena-admin.session_token=dummy" },
    /** Header untuk POST/PATCH/DELETE dengan CSRF valid. */
    write: {
      cookie: `khena-admin.session_token=dummy; khena-admin.csrf=${token}`,
      "x-csrf-token": token,
      "content-type": "application/json",
    },
  };
}
