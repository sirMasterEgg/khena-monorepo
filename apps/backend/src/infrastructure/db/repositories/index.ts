import type { Repositories } from "../../../application/ports/unit-of-work.port";
import type { DbExecutor } from "../executor";
import { DrizzleAdminLoginRepository } from "./drizzle-admin-login.repository";
import { DrizzleAdministratorRepository } from "./drizzle-administrator.repository";
import { DrizzleCareInstructionRepository } from "./drizzle-care-instruction.repository";
import { DrizzleCategoryRepository } from "./drizzle-category.repository";
import { DrizzleCollectionRepository } from "./drizzle-collection.repository";
import { DrizzleColorRepository } from "./drizzle-color.repository";
import { DrizzleCustomerRepository } from "./drizzle-customer.repository";
import { DrizzleDiscountRepository } from "./drizzle-discount.repository";
import { DrizzleFinishRepository } from "./drizzle-finish.repository";
import { DrizzleFolderRepository } from "./drizzle-folder.repository";
import { DrizzleInvoiceSequenceRepository } from "./drizzle-invoice-sequence.repository";
import { DrizzleMediaRepository } from "./drizzle-media.repository";
import { DrizzleOrderRepository } from "./drizzle-order.repository";
import { DrizzlePageRepository } from "./drizzle-page.repository";
import { DrizzlePermissionRepository } from "./drizzle-permission.repository";
import { DrizzleProductRepository } from "./drizzle-product.repository";
import { DrizzleProductImageRepository } from "./drizzle-product-image.repository";
import { DrizzlePurchaseOrderRepository } from "./drizzle-purchase-order.repository";
import { DrizzleRoleRepository } from "./drizzle-role.repository";
import { DrizzleRoomTypeRepository } from "./drizzle-room-type.repository";
import { DrizzleStockRepository } from "./drizzle-stock.repository";
import { DrizzleSupplierRepository } from "./drizzle-supplier.repository";
import { DrizzleUserAccountRepository } from "./drizzle-user-account.repository";
import { DrizzleVariantRepository } from "./drizzle-variant.repository";

/**
 * Membuat SEMUA repository Drizzle yang terikat ke satu executor. Dipakai
 * container (executor = db) dan DrizzleUnitOfWork (executor = tx).
 * Setiap instruksi yang menambah repository wajib menambahkannya di sini.
 */
export function createRepositories(executor: DbExecutor): Repositories {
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
  };
}
