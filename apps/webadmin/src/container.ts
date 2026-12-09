// Composition root: satu-satunya tempat adapter infrastructure dibuat dan dirangkai.
import { BetterAuthAdminGateway } from "./infrastructure/auth/better-auth-admin-gateway";
import { HttpActionLogger } from "./infrastructure/logging/http-action-logger";
import { HttpAccessRepository } from "./infrastructure/repositories/http-access.repository";
import { HttpCategoryRepository } from "./infrastructure/repositories/http-category.repository";
import { HttpColorRepository } from "./infrastructure/repositories/http-color.repository";
import { HttpOrderRepository } from "./infrastructure/repositories/http-order.repository";
import { HttpProductRepository } from "./infrastructure/repositories/http-product.repository";

export { setUnauthorizedHandler } from "./infrastructure/http/api-client";

export const container = {
  logger: new HttpActionLogger(),
  auth: new BetterAuthAdminGateway(),
  categories: new HttpCategoryRepository(),
  colors: new HttpColorRepository(),
  products: new HttpProductRepository(),
  orders: new HttpOrderRepository(),
  access: new HttpAccessRepository(),
};
