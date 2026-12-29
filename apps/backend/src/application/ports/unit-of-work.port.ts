import type { AdminLoginRepository } from "../../domain/access/admin-login.repository";
import type { AdministratorRepository } from "../../domain/access/administrator.repository";
import type { PermissionRepository } from "../../domain/access/permission.repository";
import type { RoleRepository } from "../../domain/access/role.repository";
import type { UserAccountRepository } from "../../domain/account/user-account.repository";
import type {
  ApplicantRepository,
  AttachmentRepository,
  DepartmentRepository,
  EmploymentTypeRepository,
  JobRepository,
} from "../../domain/career/career.repository";
import type { CareInstructionRepository } from "../../domain/catalog/care-instruction";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import type { FinishRepository } from "../../domain/catalog/finish.repository";
import type { ProductRepository } from "../../domain/catalog/product.repository";
import type { ProductImageRepository } from "../../domain/catalog/product-image.repository";
import type { RoomTypeRepository } from "../../domain/catalog/room-type.repository";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import type { PageRepository } from "../../domain/cms/page.repository";
import type { PageUploadRepository } from "../../domain/cms/page-upload.repository";
import type { CollectionRepository } from "../../domain/collection/collection.repository";
import type { CustomerRepository } from "../../domain/customer/customer.repository";
import type { DiscountRepository } from "../../domain/discount/discount.repository";
import type {
  InquiryRepository,
  LeadRepository,
  NewsletterRepository,
} from "../../domain/inquiry/inquiry.repository";
import type { FolderRepository } from "../../domain/media/folder.repository";
import type { MediaRepository } from "../../domain/media/media.repository";
import type { NotificationRepository } from "../../domain/notification/notification.repository";
import type {
  InvoiceSequenceRepository,
  OrderRepository,
} from "../../domain/order/order.repository";
import type { PurchaseOrderRepository } from "../../domain/purchasing/purchase-order.repository";
import type { SupplierRepository } from "../../domain/purchasing/supplier.repository";
import type { WishlistRepository } from "../../domain/wishlist/wishlist.repository";

/**
 * Kumpulan semua repository. Bertambah di setiap instruksi:
 * 04 → access, 05 → catalog, 06 → order. Tipe tiap property adalah interface
 * repository di domain, BUKAN kelas Drizzle.
 */
export interface Repositories {
  administrators: AdministratorRepository;
  roles: RoleRepository;
  permissions: PermissionRepository;
  adminLogins: AdminLoginRepository;
  userAccounts: UserAccountRepository;
  categories: CategoryRepository;
  colors: ColorRepository;
  products: ProductRepository;
  variants: VariantRepository;
  stock: StockRepository;
  productImages: ProductImageRepository;
  orders: OrderRepository;
  invoiceSequences: InvoiceSequenceRepository;
  folders: FolderRepository;
  media: MediaRepository;
  roomTypes: RoomTypeRepository;
  finishes: FinishRepository;
  careInstructions: CareInstructionRepository;
  collections: CollectionRepository;
  suppliers: SupplierRepository;
  purchaseOrders: PurchaseOrderRepository;
  customers: CustomerRepository;
  discounts: DiscountRepository;
  pages: PageRepository;
  pageUploads: PageUploadRepository;
  departments: DepartmentRepository;
  employmentTypes: EmploymentTypeRepository;
  jobs: JobRepository;
  attachments: AttachmentRepository;
  applicants: ApplicantRepository;
  inquiries: InquiryRepository;
  leads: LeadRepository;
  newsletter: NewsletterRepository;
  wishlists: WishlistRepository;
  notifications: NotificationRepository;
}

/**
 * Menjalankan beberapa operasi repository dalam SATU transaksi database.
 * `work` menerima repository yang terikat ke transaksi itu. Kalau `work`
 * melempar error, semua perubahan di-rollback.
 *
 * Aturan: JANGAN memanggil layanan luar (HTTP Midtrans/Biteship/S3) di dalam
 * `work`. Panggil sebelum atau sesudahnya (sama dengan backend lama).
 */
export interface UnitOfWork {
  run<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
}
