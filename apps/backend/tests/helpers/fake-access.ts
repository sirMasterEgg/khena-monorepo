import { ALL_PERMISSION_CODES } from "@khena/shared";
import type { Repositories } from "../../src/application/ports/unit-of-work.port";
import { FakeUnitOfWork } from "../fakes/fake-unit-of-work";
import { InMemoryAccessStore } from "../fakes/in-memory-access-store";
import { InMemoryAdminLoginRepository } from "../fakes/in-memory-admin-login.repository";
import { InMemoryAdministratorRepository } from "../fakes/in-memory-administrator.repository";
import {
  InMemoryApplicantRepository,
  InMemoryAttachmentRepository,
  InMemoryInquiryRepository,
  InMemoryJobRepository,
  InMemoryLeadRepository,
  InMemoryNamedRefRepository,
  InMemoryNewsletterRepository,
} from "../fakes/in-memory-career.repositories";
import { InMemoryCatalogStore } from "../fakes/in-memory-catalog-store";
import { InMemoryCategoryRepository } from "../fakes/in-memory-category.repository";
import { InMemoryCollectionRepository } from "../fakes/in-memory-collection.repository";
import { InMemoryColorRepository } from "../fakes/in-memory-color.repository";
import { InMemoryCustomerRepository } from "../fakes/in-memory-customer.repository";
import { InMemoryDiscountRepository } from "../fakes/in-memory-discount.repository";
import {
  InMemoryFolderRepository,
  InMemoryMediaRepository,
  InMemoryMediaStore,
} from "../fakes/in-memory-media.repository";
import { InMemoryNotificationRepository } from "../fakes/in-memory-notification.repository";
import {
  InMemoryInvoiceSequenceRepository,
  InMemoryOrderRepository,
} from "../fakes/in-memory-order.repository";
import { InMemoryPageRepository } from "../fakes/in-memory-page.repository";
import { InMemoryPageUploadRepository } from "../fakes/in-memory-page-upload.repository";
import { InMemoryPermissionRepository } from "../fakes/in-memory-permission.repository";
import { InMemoryProductRepository } from "../fakes/in-memory-product.repository";
import { InMemoryProductImageRepository } from "../fakes/in-memory-product-image.repository";
import { InMemoryPurchaseOrderRepository } from "../fakes/in-memory-purchase-order.repository";
import { InMemoryRoleRepository } from "../fakes/in-memory-role.repository";
import { InMemoryStockRepository } from "../fakes/in-memory-stock.repository";
import { InMemorySupplierRepository } from "../fakes/in-memory-supplier.repository";
import {
  InMemoryCareInstructionRepository,
  InMemoryFinishRepository,
  InMemoryRoomTypeRepository,
} from "../fakes/in-memory-taxonomy.repository";
import { InMemoryVariantRepository } from "../fakes/in-memory-variant.repository";
import { InMemoryWishlistRepository } from "../fakes/in-memory-wishlist.repository";

/** Satu set fake repository (akses + katalog) yang berbagi data, plus UnitOfWork-nya. */
export function createFakeAccess(options: { syncedPermissions?: boolean } = {}) {
  const store = new InMemoryAccessStore();
  const administrators = new InMemoryAdministratorRepository(store);
  const roles = new InMemoryRoleRepository(store);
  const permissions = new InMemoryPermissionRepository(store);
  const adminLogins = new InMemoryAdminLoginRepository(store);
  const catalogStore = new InMemoryCatalogStore();
  const categories = new InMemoryCategoryRepository(catalogStore);
  const colors = new InMemoryColorRepository(catalogStore);
  const collections = new InMemoryCollectionRepository(catalogStore);
  const roomTypes = new InMemoryRoomTypeRepository(catalogStore);
  const finishes = new InMemoryFinishRepository(catalogStore);
  const careInstructions = new InMemoryCareInstructionRepository(catalogStore);
  const products = new InMemoryProductRepository(catalogStore);
  const variants = new InMemoryVariantRepository(catalogStore);
  const stock = new InMemoryStockRepository(catalogStore);
  const productImages = new InMemoryProductImageRepository(catalogStore);
  const suppliers = new InMemorySupplierRepository();
  const purchaseOrders = new InMemoryPurchaseOrderRepository(catalogStore, suppliers);
  const orders = new InMemoryOrderRepository();
  const customers = new InMemoryCustomerRepository(orders);
  const discounts = new InMemoryDiscountRepository(catalogStore, customers, orders);
  const invoiceSequences = new InMemoryInvoiceSequenceRepository();
  const pages = new InMemoryPageRepository();
  const pageUploads = new InMemoryPageUploadRepository();
  const departments = new InMemoryNamedRefRepository();
  const employmentTypes = new InMemoryNamedRefRepository();
  const jobs = new InMemoryJobRepository(departments, employmentTypes);
  departments.usage = (id) => jobs.rows.filter((r) => !r.deleted && r.department.id === id).length;
  employmentTypes.usage = (id) =>
    jobs.rows.filter((r) => !r.deleted && r.employmentType.id === id).length;
  const attachments = new InMemoryAttachmentRepository();
  const applicants = new InMemoryApplicantRepository(jobs, attachments);
  const inquiries = new InMemoryInquiryRepository(attachments);
  const leads = new InMemoryLeadRepository();
  const newsletter = new InMemoryNewsletterRepository();
  const wishlists = new InMemoryWishlistRepository();
  const notifications = new InMemoryNotificationRepository();
  const mediaStore = new InMemoryMediaStore();
  const folders = new InMemoryFolderRepository(mediaStore);
  const media = new InMemoryMediaRepository(mediaStore);
  const repos: Repositories = {
    administrators,
    roles,
    permissions,
    adminLogins,
    userAccounts: { findByIds: async () => [], isPhoneTaken: async () => false },
    categories,
    colors,
    roomTypes,
    finishes,
    careInstructions,
    collections,
    products,
    variants,
    stock,
    productImages,
    orders,
    invoiceSequences,
    folders,
    media,
    suppliers,
    purchaseOrders,
    customers,
    discounts,
    pages,
    pageUploads,
    departments,
    employmentTypes,
    jobs,
    attachments,
    applicants,
    inquiries,
    leads,
    newsletter,
    wishlists,
    notifications,
  };
  if (options.syncedPermissions ?? true) {
    for (const code of ALL_PERMISSION_CODES) {
      const [module = "", action = ""] = code.split(".");
      store.permissions.push({
        id: store.nextId("perm"),
        code,
        module,
        action,
        createdBy: "system",
        updatedBy: "system",
        deletedBy: null,
      });
    }
  }
  return {
    store,
    catalogStore,
    repos,
    mediaStore,
    folders,
    media,
    uow: new FakeUnitOfWork(repos),
    administrators,
    roles,
    permissions,
    adminLogins,
    categories,
    colors,
    roomTypes,
    finishes,
    careInstructions,
    collections,
    products,
    variants,
    stock,
    productImages,
    orders,
    invoiceSequences,
    suppliers,
    purchaseOrders,
    customers,
    discounts,
    pages,
    pageUploads,
    departments,
    employmentTypes,
    jobs,
    attachments,
    applicants,
    inquiries,
    leads,
    newsletter,
    wishlists,
    notifications,
  };
}
