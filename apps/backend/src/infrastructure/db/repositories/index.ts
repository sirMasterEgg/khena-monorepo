import type { PublishedNotification } from "../../../application/ports/notification-hub.port";
import type { Repositories } from "../../../application/ports/unit-of-work.port";
import type { DbExecutor } from "../executor";
import { DrizzleAdminLoginRepository } from "./drizzle-admin-login.repository";
import { DrizzleAdministratorRepository } from "./drizzle-administrator.repository";
import { DrizzleApplicantRepository } from "./drizzle-applicant.repository";
import { DrizzleAttachmentRepository } from "./drizzle-attachment.repository";
import { DrizzleCareInstructionRepository } from "./drizzle-care-instruction.repository";
import { DrizzleCategoryRepository } from "./drizzle-category.repository";
import { DrizzleCollectionRepository } from "./drizzle-collection.repository";
import { DrizzleColorRepository } from "./drizzle-color.repository";
import { DrizzleCustomerRepository } from "./drizzle-customer.repository";
import { DrizzleDiscountRepository } from "./drizzle-discount.repository";
import { DrizzleFinishRepository } from "./drizzle-finish.repository";
import { DrizzleFolderRepository } from "./drizzle-folder.repository";
import { DrizzleInquiryRepository } from "./drizzle-inquiry.repository";
import { DrizzleInvoiceSequenceRepository } from "./drizzle-invoice-sequence.repository";
import { DrizzleJobRepository } from "./drizzle-job.repository";
import { DrizzleLeadRepository } from "./drizzle-lead.repository";
import { DrizzleMediaRepository } from "./drizzle-media.repository";
import { DrizzleNewsletterRepository } from "./drizzle-newsletter.repository";
import { DrizzleNotificationRepository } from "./drizzle-notification.repository";
import { DrizzleOrderRepository } from "./drizzle-order.repository";
import { DrizzlePageRepository } from "./drizzle-page.repository";
import { DrizzlePageUploadRepository } from "./drizzle-page-upload.repository";
import { DrizzlePermissionRepository } from "./drizzle-permission.repository";
import { DrizzleProductRepository } from "./drizzle-product.repository";
import { DrizzleProductImageRepository } from "./drizzle-product-image.repository";
import { DrizzlePurchaseOrderRepository } from "./drizzle-purchase-order.repository";
import {
  DrizzleDepartmentRepository,
  DrizzleEmploymentTypeRepository,
} from "./drizzle-reference.repository";
import { DrizzleRoleRepository } from "./drizzle-role.repository";
import { DrizzleRoomTypeRepository } from "./drizzle-room-type.repository";
import { DrizzleStockRepository } from "./drizzle-stock.repository";
import { DrizzleSupplierRepository } from "./drizzle-supplier.repository";
import { DrizzleUserAccountRepository } from "./drizzle-user-account.repository";
import { DrizzleVariantRepository } from "./drizzle-variant.repository";
import { DrizzleWishlistRepository } from "./drizzle-wishlist.repository";

/**
 * Membuat SEMUA repository Drizzle yang terikat ke satu executor. Dipakai
 * container (executor = db) dan DrizzleUnitOfWork (executor = tx).
 * Setiap instruksi yang menambah repository wajib menambahkannya di sini.
 */
export function createRepositories(
  executor: DbExecutor,
  hooks: { onNotificationCreated?: (notification: PublishedNotification) => void } = {},
): Repositories {
  return {
    administrators: new DrizzleAdministratorRepository(executor),
    roles: new DrizzleRoleRepository(executor),
    permissions: new DrizzlePermissionRepository(executor),
    adminLogins: new DrizzleAdminLoginRepository(executor),
    userAccounts: new DrizzleUserAccountRepository(executor),
    categories: new DrizzleCategoryRepository(executor),
    colors: new DrizzleColorRepository(executor),
    products: new DrizzleProductRepository(executor),
    variants: new DrizzleVariantRepository(executor),
    stock: new DrizzleStockRepository(executor),
    productImages: new DrizzleProductImageRepository(executor),
    orders: new DrizzleOrderRepository(executor),
    invoiceSequences: new DrizzleInvoiceSequenceRepository(executor),
    folders: new DrizzleFolderRepository(executor),
    roomTypes: new DrizzleRoomTypeRepository(executor),
    finishes: new DrizzleFinishRepository(executor),
    careInstructions: new DrizzleCareInstructionRepository(executor),
    collections: new DrizzleCollectionRepository(executor),
    media: new DrizzleMediaRepository(executor),
    suppliers: new DrizzleSupplierRepository(executor),
    purchaseOrders: new DrizzlePurchaseOrderRepository(executor),
    customers: new DrizzleCustomerRepository(executor),
    discounts: new DrizzleDiscountRepository(executor),
    pages: new DrizzlePageRepository(executor),
    pageUploads: new DrizzlePageUploadRepository(executor),
    departments: new DrizzleDepartmentRepository(executor),
    employmentTypes: new DrizzleEmploymentTypeRepository(executor),
    jobs: new DrizzleJobRepository(executor),
    attachments: new DrizzleAttachmentRepository(executor),
    applicants: new DrizzleApplicantRepository(executor),
    inquiries: new DrizzleInquiryRepository(executor),
    leads: new DrizzleLeadRepository(executor),
    newsletter: new DrizzleNewsletterRepository(executor),
    wishlists: new DrizzleWishlistRepository(executor),
    notifications: new DrizzleNotificationRepository(executor, hooks.onNotificationCreated),
  };
}
